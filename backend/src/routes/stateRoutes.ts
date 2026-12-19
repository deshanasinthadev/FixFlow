// State routes — full-database load/save and demo-data seeding.
import { Router } from "express";
import { config } from "../config/appConfig.js";
import { loadState, syncState } from "../database/stateSyncService.js";
import { seedDemoData } from "../database/demoDataService.js";
import { requireAuth } from "../authentication/authService.js";

export const stateRouter = Router();

/** Populates missing demo rows when the DB is empty and configured as the demo DB. */
export async function ensureSeeded(): Promise<{ seeded: boolean; reason: string }> {
  if (!config.seedOnEmpty) return { seeded: false, reason: "SEED_ON_EMPTY disabled" };
  if (config.db.name !== config.demoDbName) {
    return { seeded: false, reason: `database "${config.db.name}" is not the configured demo database` };
  }
  const { isDatabaseEmpty } = await import("../database/demoDataService.js");
  if (await isDatabaseEmpty()) {
    await seedDemoData();
    return { seeded: true, reason: "database was empty — demo records inserted" };
  }
  return { seeded: false, reason: "database already has records" };
}

/**
 * Guard for endpoints that expose business data. Reads stay open only when
 * REQUIRE_AUTH=false (used by the automated tests); the customer build keeps
 * them closed so no one can read customer/repair data without signing in.
 */
function readGuard(req: Parameters<typeof requireAuth>[0], res: Parameters<typeof requireAuth>[1], next: Parameters<typeof requireAuth>[2]): void {
  if (!config.requireAuthForReads) return next();
  requireAuth(req, res, next);
}

/** GET /api/state — the complete application state assembled from MySQL. */
stateRouter.get("/api/state", readGuard, async (_req, res) => {
  try {
    const auto = await ensureSeeded();
    const state = await loadState();
    res.json({ ok: true, ...state, autoSeed: auto });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/state { db } — persists UI changes (diff-sync) into MySQL. */
stateRouter.post("/api/state", requireAuth, async (req, res) => {
  try {
    const db = req.body?.db;
    if (!db || typeof db !== "object") {
      res.status(400).json({ ok: false, error: "Body must contain a `db` object." });
      return;
    }
    const summary = await syncState(db);
    res.json({ ok: true, ...summary });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

/** POST /api/seed — inserts missing demo records (idempotent, never deletes). */
stateRouter.post("/api/seed", requireAuth, async (_req, res) => {
  try {
    if (config.db.name !== config.demoDbName) {
      res.status(400).json({
        ok: false,
        error: `Refusing to seed "${config.db.name}" — the seeder only runs against the configured demo database "${config.demoDbName}".`,
      });
      return;
    }
    const result = await seedDemoData();
    res.json({ ok: true, ...result });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
