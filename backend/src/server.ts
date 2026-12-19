// FixFlow backend entry point (Node.js + Express + MySQL).
//
// Three-layer architecture — this file is the Business Logic Layer:
//   Presentation  → frontend/ (React)
//   Business      → this server (REST API)
//   Data          → MySQL database "fixflow_demo"
//
// Two ways to run it:
//   • Development  npm run dev     → API on :5174, React dev server on :8443
//   • Production   npm start       → API **and** the built React app on :8080
//                                    (single port — this is the customer build)
import express from "express";
import cors from "cors";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config/appConfig.js";
import { migrate } from "./database/schema.js";
import { closePool } from "./database/connection.js";
import { systemRouter } from "./routes/systemRoutes.js";
import { authRouter } from "./routes/authRoutes.js";
import { stateRouter, ensureSeeded } from "./routes/stateRoutes.js";
import { businessRouter } from "./routes/businessRoutes.js";
import { aiRouter } from "./routes/aiRoutes.js";

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "24mb" }));
app.use((_req, res, next) => {
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "no-referrer");
  next();
});

// REST API routes (see routes/ for each group).
app.use(systemRouter);
app.use(authRouter);
app.use(stateRouter);
app.use(businessRouter);
app.use(aiRouter);

// ---------------------------------------------------------------------------
// Production: serve the compiled React app from the same origin as the API.
// ---------------------------------------------------------------------------
// "Production" means one process serves both the API and the compiled React app.
// Development (npm start / npm run dev) keeps the API on its own port so the
// Vite dev server can proxy to it.
const productionMode = process.env.FIXFLOW_MODE === "production" || process.env.NODE_ENV === "production";
const indexHtml = path.join(config.frontendDir, "index.html");
const frontendBuilt = config.serveFrontend && productionMode && fs.existsSync(indexHtml);

if (productionMode && config.serveFrontend && !frontendBuilt) {
  console.warn(
    `[fixflow-api] no frontend build found at ${config.frontendDir} — run "npm run build" in frontend/ (the API still works).`,
  );
}

if (frontendBuilt) {
  // Hashed asset files can be cached aggressively; index.html must not be.
  app.use(
    "/assets",
    express.static(path.join(config.frontendDir, "assets"), {
      immutable: true,
      maxAge: "1y",
      fallthrough: true,
    }),
  );
  app.use(
    express.static(config.frontendDir, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.endsWith("index.html")) res.setHeader("cache-control", "no-store");
      },
    }),
  );
}

// Unknown API routes answer with JSON instead of the single-page app shell.
app.use("/api", (_req, res) => {
  res.status(404).json({ ok: false, error: "Unknown API endpoint." });
});

// Any other GET is a client-side route (React router) — return index.html.
app.get("*", (req, res, next) => {
  if (!frontendBuilt || req.method !== "GET") return next();
  res.setHeader("cache-control", "no-store");
  res.sendFile(indexHtml);
});

async function start(): Promise<void> {
  console.log("[fixflow-api] applying database migrations…");
  const migrated = await migrate();
  console.log(`[fixflow-api] database "${migrated.database}" ready (${migrated.tables.length} tables)`);
  if (config.seedOnEmpty && config.db.name === config.demoDbName) {
    const auto = await ensureSeeded();
    if (auto.seeded) console.log(`[fixflow-api] auto-seed: ${auto.reason}`);
  }

  // In production the app and the API share one port; in development the API
  // keeps its own port because Vite serves the React app.
  const port = frontendBuilt ? config.appPort : config.apiPort;
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`[fixflow-api] listening on http://0.0.0.0:${port}`);
    console.log(`[fixflow-api] database ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.name}`);
    console.log(`[fixflow-api] AI service ${config.aiUrl}`);
    if (frontendBuilt) console.log(`[fixflow-api] web app     http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await closePool();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error) => {
  console.error("[fixflow-api] failed to start:", error);
  process.exit(1);
});

export { app };
