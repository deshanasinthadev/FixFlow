// System routes — service health and statistics.
import { Router } from "express";
import { config } from "../config/appConfig.js";
import { ping } from "../database/connection.js";
import { tableCounts } from "../database/stateSyncService.js";
import { aiHealth } from "../services/aiService.js";
import { saveUpload } from "../services/fileStorageService.js";
import { bearer, requireAuth } from "../authentication/authService.js";

export const systemRouter = Router();

/** GET /api/health — database + AI service liveness. */
systemRouter.get("/api/health", async (_req, res) => {
  const db = await ping();
  const ai = await aiHealth();
  res.json({
    ok: db.ok,
    service: "fixflow-api",
    database: {
      ok: db.ok,
      name: config.db.name,
      host: `${config.db.host}:${config.db.port}`,
      user: config.db.user,
      version: db.version,
      error: db.error,
    },
    ai: { ok: ai.ok, url: config.aiUrl, detail: ai.detail },
    time: new Date().toISOString(),
  });
});

/** GET /api/stats/counts — per-table row counts. */
systemRouter.get("/api/stats/counts", async (_req, res) => {
  try {
    res.json({ ok: true, database: config.db.name, counts: await tableCounts() });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/**
 * POST /api/files — file upload (cloud storage adapter).
 * Body: { name, contentType, dataBase64 }. Requires a valid JWT.
 * Stores through the configured storage provider (see fileStorageService).
 */
systemRouter.post("/api/files", requireAuth, async (req, res) => {
  try {
    const { name, contentType, dataBase64 } = req.body ?? {};
    if (typeof dataBase64 !== "string" || dataBase64.length === 0) {
      res.status(400).json({ ok: false, error: "Body must contain dataBase64." });
      return;
    }
    const result = await saveUpload({
      name: String(name ?? "upload.bin"),
      contentType: String(contentType ?? "application/octet-stream"),
      data: Buffer.from(dataBase64, "base64"),
    });
    res.json({ ok: true, ...result });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
