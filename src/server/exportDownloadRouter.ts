import express, { type Request, type Response, type RequestHandler } from "express";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { createRateLimiter } from "./rateLimit";

export interface StagedExportFile {
  token: string;
  buffer: Buffer;
  filename: string;
  asciiFilename: string;
  mimeType: string;
  ownerUid: string;
  createdAt: number;
  expiresAt: number;
}

interface StagedExportMeta {
  token: string;
  filename: string;
  asciiFilename: string;
  mimeType: string;
  ownerUid: string;
  size: number;
  createdAt: number;
  expiresAt: number;
}

export interface ExportDownloadRouterDeps {
  verifyAppCheck: RequestHandler;
  requireAuth: RequestHandler;
  requireActiveUser: RequestHandler;
}

const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file
const MAX_TOTAL_BYTES = 100 * 1024 * 1024; // 100 MB in-memory cap
const MAX_FILES = 100;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{32,80}$/;

const EXPORT_TMP_DIR = path.join(os.tmpdir(), "ovid-erp-exports");

function ensureTmpDir(): void {
  try {
    if (!fs.existsSync(EXPORT_TMP_DIR)) {
      fs.mkdirSync(EXPORT_TMP_DIR, { recursive: true });
    }
  } catch {
    // Non-fatal: in-memory Map still serves downloads
  }
}

function getTmpPaths(token: string): { dataPath: string; metaPath: string } {
  return {
    dataPath: path.join(EXPORT_TMP_DIR, `${token}.bin`),
    metaPath: path.join(EXPORT_TMP_DIR, `${token}.json`),
  };
}

function persistStagedToDisk(entry: StagedExportFile): void {
  try {
    ensureTmpDir();
    const { dataPath, metaPath } = getTmpPaths(entry.token);
    const meta: StagedExportMeta = {
      token: entry.token,
      filename: entry.filename,
      asciiFilename: entry.asciiFilename,
      mimeType: entry.mimeType,
      ownerUid: entry.ownerUid,
      size: entry.buffer.length,
      createdAt: entry.createdAt,
      expiresAt: entry.expiresAt,
    };
    fs.writeFileSync(dataPath, entry.buffer);
    fs.writeFileSync(metaPath, JSON.stringify(meta), "utf-8");
  } catch {
    // Non-fatal fallback: in-memory Map still holds the file
  }
}

function readStagedFromDisk(token: string, now: number): StagedExportFile | null {
  try {
    const { dataPath, metaPath } = getTmpPaths(token);
    if (!fs.existsSync(metaPath) || !fs.existsSync(dataPath)) return null;
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as StagedExportMeta;
    if (!meta || meta.expiresAt <= now) {
      deleteStagedFromDisk(token);
      return null;
    }
    const buffer = fs.readFileSync(dataPath);
    return {
      token: meta.token,
      buffer,
      filename: meta.filename,
      asciiFilename: meta.asciiFilename,
      mimeType: meta.mimeType,
      ownerUid: meta.ownerUid,
      createdAt: meta.createdAt,
      expiresAt: meta.expiresAt,
    };
  } catch {
    return null;
  }
}

function deleteStagedFromDisk(token: string): void {
  try {
    const { dataPath, metaPath } = getTmpPaths(token);
    if (fs.existsSync(dataPath)) fs.unlinkSync(dataPath);
    if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
  } catch {
    // Ignore cleanup errors
  }
}

const ALLOWED_EXT_TO_MIME: Record<string, string> = {
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pdf": "application/pdf",
  ".csv": "text/csv; charset=utf-8",
  ".html": "text/html; charset=utf-8",
};

const ALLOWED_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/pdf",
  "text/csv",
  "text/html",
  "application/octet-stream",
]);

export function sanitizeExportFilename(rawName: unknown): {
  filename: string;
  asciiFilename: string;
  ext: string;
} {
  const base =
    String(rawName || "Panel_Register.xlsx")
      .replace(/\\/g, "/")
      .split("/")
      .pop() || "Panel_Register.xlsx";

  const cleaned = base
    .replace(/[\r\n\0"<>:|?*]/g, "_")
    .replace(/\s+/g, "_")
    .trim()
    .slice(0, 140);

  const lower = cleaned.toLowerCase();
  let ext = "";
  for (const candidate of Object.keys(ALLOWED_EXT_TO_MIME)) {
    if (lower.endsWith(candidate)) {
      ext = candidate;
      break;
    }
  }
  if (!ext) {
    ext = ".xlsx";
  }

  const filename = lower.endsWith(ext) ? cleaned : `${cleaned}${ext}`;
  const asciiStem = filename
    .slice(0, -ext.length)
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const asciiFilename = `${asciiStem || "Panel_Register"}${ext}`;

  return { filename, asciiFilename, ext };
}

export function createExportDownloadRouter(deps: ExportDownloadRouterDeps) {
  const router = express.Router();
  const staged = new Map<string, StagedExportFile>();
  let totalBytes = 0;

  const stageRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
  });

  const sweepExpired = (now: number = Date.now()) => {
    for (const [token, entry] of staged.entries()) {
      if (entry.expiresAt <= now) {
        staged.delete(token);
        totalBytes = Math.max(0, totalBytes - entry.buffer.length);
        deleteStagedFromDisk(token);
      }
    }
    try {
      if (fs.existsSync(EXPORT_TMP_DIR)) {
        for (const name of fs.readdirSync(EXPORT_TMP_DIR)) {
          if (!name.endsWith(".json")) continue;
          const token = name.slice(0, -5);
          if (!TOKEN_REGEX.test(token)) continue;
          try {
            const meta = JSON.parse(
              fs.readFileSync(path.join(EXPORT_TMP_DIR, name), "utf-8")
            ) as StagedExportMeta;
            if (!meta || meta.expiresAt <= now) {
              deleteStagedFromDisk(token);
            }
          } catch {
            deleteStagedFromDisk(token);
          }
        }
      }
    } catch {
      // Ignore disk sweep errors
    }
  };

  const evictIfNeeded = (incomingBytes: number) => {
    sweepExpired();
    if (staged.size < MAX_FILES && totalBytes + incomingBytes <= MAX_TOTAL_BYTES) {
      return;
    }
    const entries = Array.from(staged.values()).sort((a, b) => a.createdAt - b.createdAt);
    for (const old of entries) {
      if (staged.size < MAX_FILES && totalBytes + incomingBytes <= MAX_TOTAL_BYTES) {
        break;
      }
      staged.delete(old.token);
      totalBytes = Math.max(0, totalBytes - old.buffer.length);
      deleteStagedFromDisk(old.token);
    }
  };

  const storeAndRespond = (
    req: Request,
    res: Response,
    buffer: Buffer,
    rawName: unknown
  ) => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      return res.status(400).json({
        success: false,
        error: "empty_export",
        message: "Export file body is empty or unsupported content type.",
      });
    }
    if (buffer.length > MAX_FILE_BYTES) {
      return res.status(413).json({
        success: false,
        error: "export_too_large",
        message: "Export file exceeds 15 MB limit.",
      });
    }

    const { filename, asciiFilename, ext } = sanitizeExportFilename(rawName);
    const mimeType = ALLOWED_EXT_TO_MIME[ext] || "application/octet-stream";

    evictIfNeeded(buffer.length);

    const now = Date.now();
    const token = crypto.randomBytes(32).toString("base64url");
    const bufferCopy = Buffer.from(buffer);
    const ownerUid = String((req as any).authUser?.uid || "");

    const entry: StagedExportFile = {
      token,
      buffer: bufferCopy,
      filename,
      asciiFilename,
      mimeType,
      ownerUid,
      createdAt: now,
      expiresAt: now + DEFAULT_TTL_MS,
    };

    staged.set(token, entry);
    totalBytes += bufferCopy.length;
    persistStagedToDisk(entry);

    // Include safe ASCII filename in path so Android DownloadManager names the saved file properly
    const downloadUrl = `/api/exports/file/${token}/${encodeURIComponent(asciiFilename)}`;

    return res.status(200).json({
      success: true,
      token,
      downloadUrl,
      legacyDownloadUrl: `/api/exports/file/${token}`,
      filename,
      asciiFilename,
      mimeType,
      size: bufferCopy.length,
      expiresInSeconds: Math.floor(DEFAULT_TTL_MS / 1000),
    });
  };

  router.post(
    "/api/exports/stage",
    deps.verifyAppCheck,
    deps.requireAuth,
    deps.requireActiveUser,
    stageRateLimit,
    express.raw({
      type: (req) => {
        const ct = String(req.headers["content-type"] || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        return ALLOWED_MIME_TYPES.has(ct);
      },
      limit: MAX_FILE_BYTES,
    }),
    (req: Request, res: Response) => {
      try {
        const rawHeaderName = req.header("X-Export-Filename");
        let rawName: unknown = req.query.filename;
        if (rawHeaderName) {
          try {
            rawName = decodeURIComponent(rawHeaderName);
          } catch {
            rawName = rawHeaderName;
          }
        }
        return storeAndRespond(req, res, req.body as Buffer, rawName);
      } catch (err: any) {
        return res.status(500).json({
          success: false,
          error: "stage_failed",
          message: err?.message || "Failed to stage export file.",
        });
      }
    }
  );

  // JSON base64 fallback for proxies/WebViews that strip or corrupt raw binary POST bodies
  router.post(
    "/api/exports/stage-base64",
    deps.verifyAppCheck,
    deps.requireAuth,
    deps.requireActiveUser,
    stageRateLimit,
    express.json({ limit: "22mb" }),
    (req: Request, res: Response) => {
      try {
        const rawBase64 = String(req.body?.base64 || "").trim();
        const cleanedBase64 = rawBase64.includes(",")
          ? rawBase64.slice(rawBase64.indexOf(",") + 1)
          : rawBase64;
        if (!cleanedBase64) {
          return res.status(400).json({
            success: false,
            error: "empty_export",
            message: "Export base64 payload is empty.",
          });
        }
        const buffer = Buffer.from(cleanedBase64, "base64");
        const rawName = req.body?.filename || req.query.filename;
        return storeAndRespond(req, res, buffer, rawName);
      } catch (err: any) {
        return res.status(500).json({
          success: false,
          error: "stage_failed",
          message: err?.message || "Failed to decode and stage export file.",
        });
      }
    }
  );

  const handleFileDownload = (req: Request, res: Response, headOnly: boolean) => {
    const now = Date.now();
    sweepExpired(now);
    const token = String(req.params.token || "").trim();
    if (!TOKEN_REGEX.test(token)) {
      return res.status(400).send("Invalid download token.");
    }

    let entry = staged.get(token) || null;
    if (!entry) {
      entry = readStagedFromDisk(token, now);
      if (entry) {
        staged.set(token, entry);
        totalBytes += entry.buffer.length;
      }
    }
    if (!entry) {
      return res.status(404).send("Download link has expired or does not exist.");
    }

    const allowInline =
      String(req.query.inline || "") === "1" && entry.mimeType === "application/pdf";
    const dispositionType = allowInline ? "inline" : "attachment";
    const encodedUtf8 = encodeURIComponent(entry.filename).replace(/'/g, "%27");
    res.setHeader("Content-Type", entry.mimeType);
    res.setHeader(
      "Content-Disposition",
      `${dispositionType}; filename="${entry.asciiFilename}"; filename*=UTF-8''${encodedUtf8}`
    );
    res.setHeader("Content-Length", String(entry.buffer.length));
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");

    if (headOnly) {
      return res.status(200).end();
    }
    return res.status(200).end(entry.buffer);
  };

  router.head("/api/exports/file/:token/:filename", (req, res) =>
    handleFileDownload(req, res, true)
  );
  router.get("/api/exports/file/:token/:filename", (req, res) =>
    handleFileDownload(req, res, false)
  );
  router.head("/api/exports/file/:token", (req, res) =>
    handleFileDownload(req, res, true)
  );
  router.get("/api/exports/file/:token", (req, res) =>
    handleFileDownload(req, res, false)
  );

  return { router, staged };
}
