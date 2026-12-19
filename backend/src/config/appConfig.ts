import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Finds the FixFlow project root (the folder that contains `backend/` and
 * `ai/`). Works both when running from source (`backend/src/config`) and from
 * the bundled production build (`backend/dist`), so paths never depend on the
 * current working directory.
 */
function findProjectRoot(start: string): string {
  let current = start;
  for (let depth = 0; depth < 8; depth += 1) {
    const looksLikeRoot =
      fs.existsSync(path.join(current, "ai", "app.py")) &&
      fs.existsSync(path.join(current, "backend", "package.json"));
    if (looksLikeRoot) return current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(start, "..", "..");
}

export const projectRoot = process.env.FIXFLOW_ROOT
  ? path.resolve(process.env.FIXFLOW_ROOT)
  : findProjectRoot(here);

// Load environment from the project root first, then from backend/.env
// (backend/.env wins because dotenv does not overwrite existing keys).
dotenv.config({ path: path.join(projectRoot, ".env") });
dotenv.config({ path: path.join(projectRoot, "backend", ".env") });

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

const frontendDir = process.env.STATIC_DIR
  ? path.resolve(projectRoot, process.env.STATIC_DIR)
  : path.join(projectRoot, "frontend", "dist");

export const config = {
  /** Absolute path of the FixFlow folder (contains backend/, frontend/, ai/). */
  rootDir: projectRoot,
  /** MySQL connection — a local MySQL 8 server, or the bundled MySQL-protocol engine. */
  db: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: num(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || "fixflow",
    password: process.env.DB_PASSWORD || "fixflow",
    name: process.env.DB_NAME || "fixflow_demo",
  },
  /**
   * Single port used by the customer build: the API plus the built React app
   * are served together on http://localhost:<appPort>.
   */
  appPort: num(process.env.APP_PORT, 8080),
  /** Port used when the API runs on its own (development / Vite setup). */
  apiPort: num(process.env.API_PORT, 5174),
  /** Serve the compiled React frontend from this folder (production). */
  serveFrontend: bool(process.env.SERVE_FRONTEND, true),
  frontendDir,
  aiUrl: (process.env.AI_URL || "http://127.0.0.1:8090").replace(/\/$/, ""),
  tokenSecret: process.env.TOKEN_SECRET || "fixflow-demo-secret",
  /** Where the local file-storage provider writes uploads (cloud adapter: see services/fileStorageService). */
  storageDir: process.env.STORAGE_DIR || path.join(projectRoot, "storage", "uploads"),
  /**
   * When true (the explicitly configured demo database), missing demo records
   * are populated automatically on first load. The seeder is idempotent and
   * NEVER deletes or overwrites existing rows.
   */
  seedOnEmpty: bool(process.env.SEED_ON_EMPTY, true),
  /** Guard: the seeder only runs against a database whose name matches. */
  demoDbName: process.env.DEMO_DB_NAME || "fixflow_demo",
  /** Require a signed-in user (JWT) to read business data. */
  requireAuthForReads: bool(process.env.REQUIRE_AUTH, true),
};
