import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, "..", ".env") });

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export const config = {
  /** MySQL connection — on the demo machine this is the local MySQL 8 server. */
  db: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: num(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || "fixflow",
    password: process.env.DB_PASSWORD || "fixflow",
    name: process.env.DB_NAME || "fixflow_demo",
  },
  apiPort: num(process.env.API_PORT, 5174),
  aiUrl: (process.env.AI_URL || "http://127.0.0.1:8090").replace(/\/$/, ""),
  tokenSecret: process.env.TOKEN_SECRET || "fixflow-demo-secret",
  /** Where the local file-storage provider writes uploads (cloud adapter: see services/fileStorageService). */
  storageDir: process.env.STORAGE_DIR || path.join(here, "..", "..", "..", "storage", "uploads"),
  /**
   * When true (the explicitly configured demo database), missing demo records
   * are populated automatically on first load. The seeder is idempotent and
   * NEVER deletes or overwrites existing rows.
   */
  seedOnEmpty: bool(process.env.SEED_ON_EMPTY, true),
  /** Guard: the seeder only runs against a database whose name matches. */
  demoDbName: process.env.DEMO_DB_NAME || "fixflow_demo",
};
