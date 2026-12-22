import { describe, it, expect, vi, afterEach } from "vitest";
import {
  executeVerifiedWrite,
  verifyBatchOnServer,
  buildFirebaseConsolePanelsUrl,
  SLOW_SAVE_PENDING_MESSAGE,
  NOT_SIGNED_IN_MESSAGE,
} from "../services/verifiedWriteHelper";
import { detectQrPayloadFormat } from "../services/panelScanRegistrationService";

afterEach(() => {
  vi.useRealTimers();
});

describe("executeVerifiedWrite", () => {
  const samplePanel = {
    id: "PNL-001",
    serialNumber: "V1250500021847",
    location: "Project Alpha",
  };

  it("marks synced and returns verifiedAt when server read-back matches id, serialNumber, and location", async () => {
    const writeFn = vi.fn().mockResolvedValue(undefined);
    const readBackFn = vi.fn().mockResolvedValue({
      exists: () => true,
      data: () => ({
        id: "PNL-001",
        serialNumber: "V1250500021847",
        location: "Project Alpha",
      }),
    });
    const onQueue = vi.fn();

    const result = await executeVerifiedWrite({
      collectionName: "formworkPanels",
      id: samplePanel.id,
      payload: samplePanel,
      hasCurrentUser: true,
      writeFn,
      readBackFn,
      onQueue,
    });

    expect(writeFn).toHaveBeenCalledTimes(1);
    expect(readBackFn).toHaveBeenCalledTimes(1);
    expect(onQueue).not.toHaveBeenCalled();
    expect(result.synced).toBe(true);
    expect(result.queued).toBe(false);
    expect(result.verifiedAt).toBeTruthy();
    expect(() => new Date(result.verifiedAt!).toISOString()).not.toThrow();
  });

  it("keeps panel pending and queues when write succeeds but server read-back differs", async () => {
    const writeFn = vi.fn().mockResolvedValue(undefined);
    const readBackFn = vi.fn().mockResolvedValue({
      exists: () => true,
      data: () => ({
        id: "PNL-001",
        serialNumber: "V1250500021847",
        location: "Different Project",
      }),
    });
    const onQueue = vi.fn();

    const result = await executeVerifiedWrite({
      collectionName: "formworkPanels",
      id: samplePanel.id,
      payload: samplePanel,
      hasCurrentUser: true,
      writeFn,
      readBackFn,
      onQueue,
    });

    expect(result.synced).toBe(false);
    expect(result.queued).toBe(true);
    expect(result.errorCode).toBe("verify-mismatch");
    expect(result.error).toContain("location");
    expect(onQueue).toHaveBeenCalledTimes(1);
    expect(result.verifiedAt).toBeUndefined();
  });

  it("keeps panel pending and queues when write succeeds but server read-back doc is missing", async () => {
    const onQueue = vi.fn();
    const result = await executeVerifiedWrite({
      collectionName: "formworkPanels",
      id: samplePanel.id,
      payload: samplePanel,
      hasCurrentUser: true,
      writeFn: vi.fn().mockResolvedValue(undefined),
      readBackFn: vi.fn().mockResolvedValue({
        exists: () => false,
        data: () => undefined,
      }),
      onQueue,
    });

    expect(result.synced).toBe(false);
    expect(result.queued).toBe(true);
    expect(result.errorCode).toBe("verify-missing");
    expect(onQueue).toHaveBeenCalledTimes(1);
  });

  it("queues and returns SLOW_SAVE_PENDING_MESSAGE when write/verify times out", async () => {
    vi.useFakeTimers();
    const onQueue = vi.fn();
    const neverResolves = () => new Promise<void>(() => {});

    const promise = executeVerifiedWrite({
      collectionName: "formworkPanels",
      id: samplePanel.id,
      payload: samplePanel,
      hasCurrentUser: true,
      timeoutMs: 20_000,
      writeFn: neverResolves,
      readBackFn: vi.fn(),
      onQueue,
    });

    await vi.advanceTimersByTimeAsync(20_000);
    const result = await promise;

    expect(result.synced).toBe(false);
    expect(result.queued).toBe(true);
    expect(result.errorCode).toBe("timeout");
    expect(result.error).toBe(SLOW_SAVE_PENDING_MESSAGE);
    expect(onQueue).toHaveBeenCalledWith(SLOW_SAVE_PENDING_MESSAGE, "timeout");
  });

  it("refuses write and queues immediately when no user is signed in", async () => {
    const writeFn = vi.fn();
    const readBackFn = vi.fn();
    const onQueue = vi.fn();

    const result = await executeVerifiedWrite({
      collectionName: "formworkPanels",
      id: samplePanel.id,
      payload: samplePanel,
      hasCurrentUser: false,
      writeFn,
      readBackFn,
      onQueue,
    });

    expect(writeFn).not.toHaveBeenCalled();
    expect(readBackFn).not.toHaveBeenCalled();
    expect(onQueue).toHaveBeenCalledWith(NOT_SIGNED_IN_MESSAGE, "not-signed-in");
    expect(result.synced).toBe(false);
    expect(result.queued).toBe(true);
    expect(result.errorCode).toBe("not-signed-in");
    expect(result.error).toBe(NOT_SIGNED_IN_MESSAGE);
  });

  it("verifies panelMovementLogs fields (id, panelId, toLocation)", async () => {
    const log = {
      id: "LOG-1",
      panelId: "PNL-001",
      toLocation: "Project Alpha",
    };
    const onQueue = vi.fn();

    const mismatch = await executeVerifiedWrite({
      collectionName: "panelMovementLogs",
      id: log.id,
      payload: log,
      hasCurrentUser: true,
      writeFn: vi.fn().mockResolvedValue(undefined),
      readBackFn: vi.fn().mockResolvedValue({
        exists: () => true,
        data: () => ({ ...log, toLocation: "Wrong Site" }),
      }),
      onQueue,
    });

    expect(mismatch.synced).toBe(false);
    expect(mismatch.errorCode).toBe("verify-mismatch");
    expect(onQueue).toHaveBeenCalledTimes(1);
  });

  it("does not queue on permission-denied errors", async () => {
    const onQueue = vi.fn();
    const result = await executeVerifiedWrite({
      collectionName: "formworkPanels",
      id: samplePanel.id,
      payload: samplePanel,
      hasCurrentUser: true,
      writeFn: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("Missing or insufficient permissions"), {
            code: "permission-denied",
          })
        ),
      readBackFn: vi.fn(),
      onQueue,
    });

    expect(result.synced).toBe(false);
    expect(result.queued).toBe(false);
    expect(result.errorCode).toBe("permission-denied");
    expect(onQueue).not.toHaveBeenCalled();
  });
});

describe("verifyBatchOnServer", () => {
  it("reports found, missing, and errored panel ids accurately", async () => {
    const fetchFn = vi.fn(async (id: string) => {
      if (id === "PNL-1") {
        return { exists: () => true, data: () => ({ id: "PNL-1", serialNumber: "S1" }) };
      }
      if (id === "PNL-2") {
        return { exists: () => false, data: () => undefined };
      }
      throw new Error("Network unavailable");
    });

    const res = await verifyBatchOnServer(
      ["PNL-1", "PNL-2", "PNL-3", "PNL-1"],
      fetchFn
    );

    expect(res.total).toBe(3);
    expect(res.foundIds).toEqual(["PNL-1"]);
    expect(res.missingIds).toEqual(["PNL-2", "PNL-3"]);
    expect(res.errors["PNL-3"]).toBe("Network unavailable");
    expect(res.foundDocs).toHaveLength(1);
  });
});

describe("buildFirebaseConsolePanelsUrl", () => {
  it("builds URL for a named Firestore database", () => {
    const url = buildFirebaseConsolePanelsUrl(
      "digital-construction-erp",
      "ai-studio-ovidrealestateal-2aa0489d-a7f9-4ce4-a1a5-8c801423f125"
    );
    expect(url).toBe(
      "https://console.firebase.google.com/project/digital-construction-erp/firestore/databases/ai-studio-ovidrealestateal-2aa0489d-a7f9-4ce4-a1a5-8c801423f125/data/~2FformworkPanels"
    );
  });

  it("uses -default- segment when database id is default or empty", () => {
    expect(buildFirebaseConsolePanelsUrl("my-proj", "(default)")).toBe(
      "https://console.firebase.google.com/project/my-proj/firestore/databases/-default-/data/~2FformworkPanels"
    );
    expect(buildFirebaseConsolePanelsUrl("my-proj", "")).toBe(
      "https://console.firebase.google.com/project/my-proj/firestore/databases/-default-/data/~2FformworkPanels"
    );
  });
});

describe("detectQrPayloadFormat", () => {
  it("detects JSON, URL, numeric barcode, delimited, and plain serial payloads", () => {
    expect(detectQrPayloadFormat('{"serial":"KK-100","code":"600W"}')).toBe("JSON");
    expect(detectQrPayloadFormat("https://example.com/qr/panel/ABC123")).toBe("URL");
    expect(detectQrPayloadFormat("1234567890123")).toBe("numeric barcode");
    expect(detectQrPayloadFormat("V1250500021847|RK|600*2450")).toBe("delimited");
    expect(detectQrPayloadFormat("Serial: V1250500021847\nSize: 600*2450")).toBe("delimited");
    expect(detectQrPayloadFormat("V1250500021847")).toBe("plain serial");
  });
});
