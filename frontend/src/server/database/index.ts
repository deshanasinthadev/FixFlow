import { drizzle } from "drizzle-orm/mysql2";
import type { Pool } from "mysql2/promise";
import { createDemoPool } from "./demo-connection";

const server = globalThis as typeof globalThis & { fixflowNextPool?: Pool };
export const pool = server.fixflowNextPool ??= createDemoPool(process.env);
export const db = drizzle(pool);
