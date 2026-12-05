import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createRateLimiter } from "../server/rateLimit";
import {
  createBiometricConnectorRouter,
  type BiometricEventPersistence,
  type StagedBiometricEvent,
} from "../server/biometricConnectorRouter";

function buildConnectorApp(options?: {
  role?: string;
  getAllowedSerials?: () => string | undefined;
  persistence?: BiometricEventPersistence;
}) {
  const app = express();
  app.use(express.json());
  const role = options?.role ?? "HR Manager";

  const verifyAppCheck = (_req: Request, _res: Response, next: NextFunction) => next();
  const requireAuth = (req: Request, _res: Response, next: NextFunction) => {
    (req as any).authUser = { uid: "hardening-test-uid" };
    next();
  };
  const requireActiveUser = (req: Request, _res: Response, next: NextFunction) => {
    (req as any).userProfile = { role, displayName: `Tester (${role})`, status: "Active" };
    next();
  };

  const connector = createBiometricConnectorRouter({
    verifyAppCheck,
    requireAuth,
    requireActiveUser,
    getSharedKey: () => "hardening-shared-key",
    getAllowedSerials: options?.getAllowedSerials,
    persistence: options?.persistence,
  });

  app.use(connector.router);
  return { app, connector };
}

describe("Backend Hardening: Rate Limiter & Biometric Connector", () => {
  it("1. createRateLimiter returns 429 with Retry-After after max requests and recovers after windowMs", async () => {
    let fakeTime = 1_700_000_000_000;
    const limiter = createRateLimiter({
      windowMs: 10_000,
      max: 3,
      now: () => fakeTime,
      name: "test",
    });

    const app = express();
    app.use("/limited", limiter, (_req, res) => res.json({ ok: true }));

    for (let i = 0; i < 3; i++) {
      const okRes = await request(app).get("/limited");
      expect(okRes.status).toBe(200);
    }

    const blockedRes = await request(app).get("/limited");
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers["retry-after"]).toBeDefined();
    expect(Number(blockedRes.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    expect(blockedRes.body.error).toBe("rate_limit_exceeded");

    // Advance clock past windowMs
    fakeTime += 10_001;
    const recoveredRes = await request(app).get("/limited");
    expect(recoveredRes.status).toBe(200);
  });

  it("2. rate limiter bucket map stays bounded <= maxKeys across many distinct keys", async () => {
    let fakeTime = 1_700_000_000_000;
    const maxKeys = 5;
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 2,
      maxKeys,
      now: () => fakeTime,
      keyFn: (req) => String(req.header("X-Client-Key") || "anon"),
    });

    const app = express();
    app.use("/bounded", limiter, (_req, res) => res.json({ ok: true }));

    for (let i = 0; i < 25; i++) {
      const res = await request(app).get("/bounded").set("X-Client-Key", `client-${i}`);
      expect(res.status).toBe(200);
      expect(limiter._size()).toBeLessThanOrEqual(maxKeys);
    }
    expect(limiter._size()).toBe(maxKeys);
  });

  it("3. enforces serial allow-list across ADMS and ingest endpoints while accepting registered serials case-insensitively", async () => {
    const { app } = buildConnectorApp({
      role: "HR Manager",
      getAllowedSerials: () => "good-1, GOOD-2",
    });

    // Unknown serial rejected with 403
    const badGet = await request(app).get("/iclock/cdata?SN=ROGUE-999");
    expect(badGet.status).toBe(403);
    expect(badGet.text).toContain("ERROR: Device not registered");

    const badPost = await request(app)
      .post("/iclock/cdata?SN=ROGUE-999&table=ATTLOG")
      .set("Content-Type", "text/plain")
      .send("101\t2026-07-21 08:00:00\t0\t15\t0");
    expect(badPost.status).toBe(403);

    const badReg = await request(app)
      .post("/iclock/registry?SN=ROGUE-999")
      .send("DeviceType=att");
    expect(badReg.status).toBe(403);

    const badIngest = await request(app)
      .post("/api/biometric/connector/ingest")
      .send({
        deviceSerialNumber: "ROGUE-999",
        events: [{ biometricUserId: "101", eventTime: "2026-07-21 08:00:00", punchType: "Check-In" }],
      });
    expect(badIngest.status).toBe(403);
    expect(badIngest.body.error).toBe("device_not_registered");

    // Unregistered poll does not record a handshake
    const badPoll = await request(app).get("/iclock/getrequest?SN=ROGUE-999");
    expect(badPoll.status).toBe(200);
    const statusBefore = await request(app).get("/api/biometric/connector/status");
    expect(statusBefore.body.handshakenDevices).toHaveLength(0);
    expect(statusBefore.body.serialAllowListActive).toBe(true);

    // Registered serials in varied casing succeed with 200
    expect((await request(app).get("/iclock/cdata?SN=GOOD-1")).status).toBe(200);
    expect((await request(app).post("/iclock/registry?SN=good-2").send("DeviceType=att")).status).toBe(200);

    const goodPost = await request(app)
      .post("/iclock/cdata?SN=Good-1&table=ATTLOG")
      .set("Content-Type", "text/plain")
      .send("101\t2026-07-21 08:02:10\t0\t15\t0");
    expect(goodPost.status).toBe(200);

    const goodIngest = await request(app)
      .post("/api/biometric/connector/ingest")
      .send({
        deviceSerialNumber: "good-2",
        events: [{ biometricUserId: "102", eventTime: "2026-07-21 08:05:00", punchType: "Check-In" }],
      });
    expect(goodIngest.status).toBe(200);
    expect(goodIngest.body.acceptedCount).toBe(1);
  });

  it("4. persists events, rehydrates on restart, deduplicates resent punches, and stops loading once committed", async () => {
    const backingStore = new Map<string, StagedBiometricEvent>();
    const saveSpy = vi.fn(async (events: StagedBiometricEvent[]) => {
      for (const evt of events) {
        if (!backingStore.has(evt.eventFingerprint)) {
          backingStore.set(evt.eventFingerprint, { ...evt });
        }
      }
    });
    const loadSpy = vi.fn(async (limit: number) => {
      return Array.from(backingStore.values())
        .filter((e) => !e.committed)
        .slice(0, limit)
        .map((e) => ({ ...e }));
    });
    const markCommittedSpy = vi.fn(async (events: StagedBiometricEvent[]) => {
      for (const evt of events) {
        backingStore.set(evt.eventFingerprint, { ...evt, committed: true });
      }
    });

    const persistence: BiometricEventPersistence = {
      saveEvents: saveSpy,
      loadPending: loadSpy,
      markCommitted: markCommittedSpy,
    };

    // Instance 1: ingest punch
    const first = buildConnectorApp({ persistence });
    await first.connector.whenReady();

    const punchPayload = "101\t2026-07-21 08:02:10\t0\t15\t0";
    const post1 = await request(first.app)
      .post("/iclock/cdata?SN=ZK-PERSIST-1&table=ATTLOG")
      .set("Content-Type", "text/plain")
      .send(punchPayload);
    expect(post1.status).toBe(200);

    // Wait microtask queue for non-blocking saveEvents call
    await new Promise((r) => setTimeout(r, 10));
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(backingStore.size).toBe(1);

    // Instance 2: rehydrate pending from persistence
    const second = buildConnectorApp({ persistence });
    await second.connector.whenReady();

    const queue2 = await request(second.app).get("/api/biometric/connector/queue");
    expect(queue2.status).toBe(200);
    expect(queue2.body.events).toHaveLength(1);
    const rehydratedId = queue2.body.events[0].id;

    // Resend same punch -> deduplicated, no duplicate pending item
    const dupIngest = await request(second.app)
      .post("/api/biometric/connector/ingest")
      .send({
        deviceSerialNumber: "ZK-PERSIST-1",
        rawAttLog: punchPayload,
      });
    expect(dupIngest.status).toBe(200);
    expect(dupIngest.body.acceptedCount).toBe(0);
    expect(dupIngest.body.duplicateCount).toBe(1);

    // Acknowledge committed
    const ackRes = await request(second.app)
      .post("/api/biometric/connector/ack")
      .send({ eventIds: [rehydratedId] });
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.acknowledged).toBe(1);
    expect(ackRes.body.remainingPending).toBe(0);

    await new Promise((r) => setTimeout(r, 10));
    expect(markCommittedSpy).toHaveBeenCalledTimes(1);

    // Instance 3: sees 0 pending events after restart
    const third = buildConnectorApp({ persistence });
    await third.connector.whenReady();
    const queue3 = await request(third.app).get("/api/biometric/connector/queue");
    expect(queue3.status).toBe(200);
    expect(queue3.body.events).toHaveLength(0);
    expect(queue3.body.pendingCount).toBe(0);

    const status3 = await request(third.app).get("/api/biometric/connector/status");
    expect(status3.body.durableStorage).toBe(true);
  });

  it("5. gracefully degrades without crashing or 500s when persistence fails on load, save, and ack", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failingPersistence: BiometricEventPersistence = {
      loadPending: async () => {
        throw new Error("firestore load failure");
      },
      saveEvents: async () => {
        throw new Error("firestore save failure");
      },
      markCommitted: async () => {
        throw new Error("firestore ack failure");
      },
    };

    const { app, connector } = buildConnectorApp({ persistence: failingPersistence });
    await expect(connector.whenReady()).resolves.toBeUndefined();

    const ingestRes = await request(app)
      .post("/iclock/cdata?SN=ZK-FAILSAFE-1&table=ATTLOG")
      .set("Content-Type", "text/plain")
      .send("202\t2026-07-21 09:00:00\t0\t1\t0");
    expect(ingestRes.status).toBe(200);
    expect(ingestRes.text).toBe("OK: 1");

    const queueRes = await request(app).get("/api/biometric/connector/queue");
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.events).toHaveLength(1);

    const ackRes = await request(app)
      .post("/api/biometric/connector/ack")
      .send({ eventIds: [queueRes.body.events[0].id] });
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.acknowledged).toBe(1);
    expect(ackRes.body.remainingPending).toBe(0);

    await new Promise((r) => setTimeout(r, 10));
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
