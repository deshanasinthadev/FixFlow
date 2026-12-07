import { readFileSync } from "node:fs";
import { createPool } from "mysql2/promise";

export function createDemoPool(env: NodeJS.ProcessEnv) {
  if (env.FIXFLOW_NEXT_DEMO !== "1" || env.MYSQL_HOST !== "127.0.0.1" ||
      env.MYSQL_DATABASE !== "fixflow_demo_next" || env.MYSQL_USER !== "fixflow_next_demo" ||
      !env.MYSQL_PASSWORD || !env.MYSQL_SERVER_PUBLIC_KEY_FILE) {
    throw new Error("Configure the isolated FixFlow Next demo database with .env.local.");
  }
  return createPool({
    host: env.MYSQL_HOST,
    port: Number(env.MYSQL_PORT || 13316),
    database: env.MYSQL_DATABASE,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    serverPublicKey: readFileSync(env.MYSQL_SERVER_PUBLIC_KEY_FILE, "utf8"),
    timezone: "Z",
    connectionLimit: 8,
  });
}
