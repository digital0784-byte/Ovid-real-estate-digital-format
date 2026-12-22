import { describe, it, expect, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import {
  createExportDownloadRouter,
  sanitizeExportFilename,
} from "../server/exportDownloadRouter";
import { isAndroidWebViewOrApk } from "../utils/mobileDownload";

describe("exportDownloadRouter (APK / WebView file downloads)", () => {
  it("sanitizes filenames safely while preserving Amharic UTF-8 and valid extensions", () => {
    const res = sanitizeExportFilename("../../Panel Register ጥይት ቤት.xlsx");
    expect(res.ext).toBe(".xlsx");
    expect(res.filename).toBe("Panel_Register_ጥይት_ቤት.xlsx");
    expect(res.asciiFilename.endsWith(".xlsx")).toBe(true);
    expect(res.filename).not.toContain("..");
    expect(res.filename).not.toContain("/");

    const fallback = sanitizeExportFilename("report");
    expect(fallback.ext).toBe(".xlsx");
    expect(fallback.filename).toBe("report.xlsx");
  });

  it("stages an Excel file and serves it via GET & HEAD with attachment headers", async () => {
    const app = express();
    const { router } = createExportDownloadRouter({
      verifyAppCheck: (_req, _res, next) => next(),
      requireAuth: (req, _res, next) => {
        (req as any).authUser = { uid: "test-user-1" };
        next();
      },
      requireActiveUser: (_req, _res, next) => next(),
    });
    app.use(router);

    const payload = Buffer.from("PK\x03\x04FAKE_XLSX_BINARY_BYTES");
    const stageRes = await request(app)
      .post("/api/exports/stage?filename=" + encodeURIComponent("Panel_Register_ጥይት_ቤት.xlsx"))
      .set(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      )
      .set("X-Export-Filename", encodeURIComponent("Panel_Register_ጥይት_ቤት.xlsx"))
      .send(payload);

    expect(stageRes.status).toBe(200);
    expect(stageRes.body.success).toBe(true);
    expect(stageRes.body.downloadUrl).toMatch(
      /^\/api\/exports\/file\/[A-Za-z0-9_-]{32,80}\/.+\.xlsx$/
    );
    expect(stageRes.body.legacyDownloadUrl).toMatch(
      /^\/api\/exports\/file\/[A-Za-z0-9_-]{32,80}$/
    );
    expect(stageRes.body.filename).toBe("Panel_Register_ጥይት_ቤት.xlsx");

    const headRes = await request(app).head(stageRes.body.downloadUrl);
    expect(headRes.status).toBe(200);
    expect(headRes.headers["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    expect(headRes.headers["content-disposition"]).toContain("attachment;");
    expect(headRes.headers["content-disposition"]).toContain("filename*=UTF-8''");
    expect(headRes.headers["x-content-type-options"]).toBe("nosniff");

    const getRes = await request(app)
      .get(stageRes.body.downloadUrl)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => cb(null, Buffer.concat(chunks)));
      });
    expect(getRes.status).toBe(200);
    expect(Buffer.compare(getRes.body, payload)).toBe(0);

    // Verify legacy token-only route also works
    const legacyGetRes = await request(app).get(stageRes.body.legacyDownloadUrl);
    expect(legacyGetRes.status).toBe(200);
  });

  it("stages PDF files via JSON base64 fallback for proxies/WebViews", async () => {
    const app = express();
    const { router, staged } = createExportDownloadRouter({
      verifyAppCheck: (_req, _res, next) => next(),
      requireAuth: (req, _res, next) => {
        (req as any).authUser = { uid: "test-user-2" };
        next();
      },
      requireActiveUser: (_req, _res, next) => next(),
    });
    app.use(router);

    const pdfBytes = Buffer.from("%PDF-1.4\nFAKE_PDF_CONTENT");
    const res = await request(app)
      .post("/api/exports/stage-base64")
      .send({
        filename: "Formwork_Report_2026-12-19.pdf",
        mimeType: "application/pdf",
        base64: pdfBytes.toString("base64"),
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.downloadUrl).toMatch(/\.pdf$/);

    // Simulate memory eviction / restart: clear in-memory Map and confirm disk fallback serves the file
    staged.clear();
    const getRes = await request(app)
      .get(res.body.downloadUrl)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on("data", (c) => chunks.push(c));
        r.on("end", () => cb(null, Buffer.concat(chunks)));
      });
    expect(getRes.status).toBe(200);
    expect(getRes.headers["content-type"]).toContain("application/pdf");
    expect(Buffer.compare(getRes.body, pdfBytes)).toBe(0);

    // Inline preview allowed for PDF when ?inline=1
    const inlineRes = await request(app).get(`${res.body.downloadUrl}?inline=1`);
    expect(inlineRes.status).toBe(200);
    expect(inlineRes.headers["content-disposition"]).toContain("inline;");
  });

  it("never serves HTML exports inline even if ?inline=1 is passed", async () => {
    const app = express();
    const { router } = createExportDownloadRouter({
      verifyAppCheck: (_req, _res, next) => next(),
      requireAuth: (req, _res, next) => {
        (req as any).authUser = { uid: "test-user-3" };
        next();
      },
      requireActiveUser: (_req, _res, next) => next(),
    });
    app.use(router);

    const stageRes = await request(app)
      .post("/api/exports/stage-base64")
      .send({
        filename: "report.html",
        mimeType: "text/html",
        base64: Buffer.from("<h1>Hi</h1>").toString("base64"),
      });
    const getRes = await request(app).get(`${stageRes.body.downloadUrl}?inline=1`);
    expect(getRes.status).toBe(200);
    expect(getRes.headers["content-disposition"]).toContain("attachment;");
  });

  it("rejects empty bodies and invalid or unknown tokens", async () => {
    const app = express();
    const { router } = createExportDownloadRouter({
      verifyAppCheck: (_req, _res, next) => next(),
      requireAuth: (_req, _res, next) => next(),
      requireActiveUser: (_req, _res, next) => next(),
    });
    app.use(router);

    const emptyRes = await request(app)
      .post("/api/exports/stage")
      .set("Content-Type", "application/pdf")
      .send(Buffer.alloc(0));
    expect(emptyRes.status).toBe(400);

    const badTokenRes = await request(app).get("/api/exports/file/short");
    expect(badTokenRes.status).toBe(400);

    const missingRes = await request(app).get(
      "/api/exports/file/" + "a".repeat(43)
    );
    expect(missingRes.status).toBe(404);
  });
});

describe("isAndroidWebViewOrApk", () => {
  const originalUA = navigator.userAgent;

  afterEach(() => {
    Object.defineProperty(navigator, "userAgent", {
      value: originalUA,
      configurable: true,
    });
  });

  it("detects Android WebView APK user agents and leaves desktop Chrome alone", () => {
    Object.defineProperty(navigator, "userAgent", {
      value:
        "Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.163 Mobile Safari/537.36",
      configurable: true,
    });
    expect(isAndroidWebViewOrApk()).toBe(true);

    Object.defineProperty(navigator, "userAgent", {
      value:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      configurable: true,
    });
    expect(isAndroidWebViewOrApk()).toBe(false);
  });
});

describe("buildAndroidBrowserIntentUrl", () => {
  it("wraps https export URLs into Android intent:// URL with fallback", async () => {
    const { buildAndroidBrowserIntentUrl } = await import("../utils/mobileDownload");
    const raw =
      "https://example.run.app/api/exports/file/TOKEN123456789012345678901234567890/Panel_Register_2026-12-21.pdf";
    const intentUrl = buildAndroidBrowserIntentUrl(raw);
    expect(intentUrl.startsWith("intent://example.run.app/api/exports/file/")).toBe(true);
    expect(intentUrl).toContain("scheme=https;");
    expect(intentUrl).toContain("S.browser_fallback_url=");
    expect(intentUrl.endsWith(";end")).toBe(true);
  });
});
