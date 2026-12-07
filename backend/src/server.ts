// FixFlow backend entry point (Node.js + Express + MySQL).
//
// Three-layer architecture — this file is the Business Logic Layer:
//   Presentation  → frontend/ (React)
//   Business      → this server (REST API on :5174)
//   Data          → MySQL database "fixflow_demo"
//
// Start with: npm start   (or START_DEMO.bat / start_demo.sh)
import express from "express";
import cors from "cors";
import { config } from "./config/appConfig.js";
import { migrate } from "./database/schema.js";
import { closePool } from "./database/connection.js";
import { systemRouter } from "./routes/systemRoutes.js";
import { authRouter } from "./routes/authRoutes.js";
import { stateRouter, ensureSeeded } from "./routes/stateRoutes.js";
import { businessRouter } from "./routes/businessRoutes.js";
import { aiRouter } from "./routes/aiRoutes.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "24mb" }));

// REST API routes (see routes/ for each group).
app.use(systemRouter);
app.use(authRouter);
app.use(stateRouter);
app.use(businessRouter);
app.use(aiRouter);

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
