import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { migrate, ping, closePool } from "./db.js";
import { loadState, syncState, tableCounts } from "./state.js";
import { isDatabaseEmpty, seedDemoData, buildDemoDatabase } from "./seed.js";
import { login, sessionForToken, verifyToken, type AppSession } from "./auth.js";
import {
  aiHealth,
  runChat,
  runDiagnosis,
  confirmDiagnosis,
  diagnosisHistory,
  chatHistory,
  saveChatMessage,
} from "./aiClient.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "24mb" }));

function bearer(req: express.Request): string | undefined {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : undefined;
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const claims = verifyToken(bearer(req));
  if (!claims) {
    res.status(401).json({ ok: false, error: "Not signed in." });
    return;
  }
  next();
}

/** Populates missing demo rows when the DB is empty and explicitly configured as the demo DB. */
async function ensureSeeded(): Promise<{ seeded: boolean; reason: string }> {
  if (!config.seedOnEmpty) return { seeded: false, reason: "SEED_ON_EMPTY disabled" };
  if (config.db.name !== config.demoDbName) {
    return { seeded: false, reason: `database "${config.db.name}" is not the configured demo database` };
  }
  if (await isDatabaseEmpty()) {
    await seedDemoData();
    return { seeded: true, reason: "database was empty — demo records inserted" };
  }
  return { seeded: false, reason: "database already has records" };
}

app.get("/api/health", async (_req, res) => {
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

app.get("/api/state", async (_req, res) => {
  try {
    const auto = await ensureSeeded();
    const state = await loadState();
    res.json({ ok: true, ...state, autoSeed: auto });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

app.post("/api/state", requireAuth, async (req, res) => {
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

app.post("/api/seed", async (_req, res) => {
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

app.get("/api/stats/counts", async (_req, res) => {
  try {
    res.json({ ok: true, database: config.db.name, counts: await tableCounts() });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  const result = await login(String(email ?? ""), String(password ?? ""));
  if (result.ok) res.json({ ok: true, session: result.session });
  else res.status(401).json(result);
});

app.post("/api/auth/me", async (req, res) => {
  const session = await sessionForToken(bearer(req) ?? "");
  if (session) res.json({ ok: true, session });
  else res.status(401).json({ ok: false, error: "Session expired." });
});

/**
 * Cloud-Functions-style dispatcher kept so the existing pages work unchanged:
 * callFunction("runAiDiagnosis", …) lands here and is routed to the Python AI
 * service and/or MySQL persistence.
 */
app.post("/api/fn/:name", requireAuth, async (req, res) => {
  const session = (await sessionForToken(bearer(req) ?? "")) as AppSession | null;
  const name = req.params.name;
  const body = req.body ?? {};
  try {
    switch (name) {
      case "runAiDiagnosis": {
        if (typeof body.prompt === "string" && !body.device) {
          res.json(await runChat(body));
          return;
        }
        const result = await runDiagnosis({
          device: body.device ?? { type: "unknown", brand: "unknown", model: "unknown" },
          complaint: String(body.complaint ?? ""),
          observations: body.observations,
          repairId: body.repairId,
          technicianId: session?.userId,
        });
        res.json(result);
        return;
      }
      case "runAiChat": {
        res.json(await runChat(body));
        return;
      }
      case "confirmAiDiagnosis": {
        res.json(await confirmDiagnosis({ diagnosisId: String(body.diagnosisId ?? ""), repairId: String(body.repairId ?? "") }));
        return;
      }
      case "getAiDiagnosisHistory": {
        res.json(await diagnosisHistory({ repairId: body.repairId }));
        return;
      }
      case "getAiChatHistory": {
        res.json(await chatHistory({ userId: body.userId ?? session?.userId, limit: body.limit }));
        return;
      }
      case "saveAiChatMessage": {
        res.json(
          await saveChatMessage({
            userId: body.userId ?? session?.userId,
            role: body.role ?? "user",
            content: String(body.content ?? ""),
          }),
        );
        return;
      }
      default:
        res.status(404).json({ ok: false, error: `Unknown function "${name}".` });
    }
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

async function start(): Promise<void> {
  console.log("[fixflow-api] applying database migrations…");
  const migrated = await migrate();
  console.log(`[fixflow-api] database "${migrated.database}" ready (${migrated.tables.length} tables)`);
  if (config.seedOnEmpty && config.db.name === config.demoDbName) {
    const auto = await ensureSeeded();
    if (auto.seeded) console.log(`[fixflow-api] auto-seed: ${auto.reason}`);
  }
  app.listen(config.apiPort, "0.0.0.0", () => {
    console.log(`[fixflow-api] listening on http://0.0.0.0:${config.apiPort}`);
    console.log(`[fixflow-api] database ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.name}`);
    console.log(`[fixflow-api] AI service ${config.aiUrl}`);
  });
}

process.on("SIGINT", async () => {
  await closePool();
  process.exit(0);
});
process.on("SIGTERM", async () => {
  await closePool();
  process.exit(0);
});

start().catch((error) => {
  console.error("[fixflow-api] failed to start:", error);
  process.exit(1);
});

export { app };
