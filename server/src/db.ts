import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";
import { config } from "./config.js";
import { APP_META_DDL, allTableSpecs, createTableSql } from "./schema.js";

export type Row = Record<string, any>;

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.name,
      waitForConnections: true,
      connectionLimit: 8,
      namedPlaceholders: false,
    });
  }
  return pool;
}

export async function q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(sql, params as any[]);
  return rows as T[];
}

export async function exec(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  // Text protocol (query) rather than prepared statements: works against every
  // MySQL-protocol server, including the sandbox stand-in.
  const [result] = await getPool().query<ResultSetHeader>(sql, params as any[]);
  return result;
}

export async function ping(): Promise<{ ok: boolean; error?: string; version?: string }> {
  try {
    const rows = await q<Row>("SELECT 1 AS ok");
    const versionRows = await q<Row>("SELECT VERSION() AS version");
    return { ok: rows.length > 0, version: String(versionRows[0]?.version ?? "unknown") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Creates the target database (MySQL) and every table if missing.
 * Idempotent: only additive DDL, nothing destructive.
 */
export async function migrate(): Promise<{ database: string; tables: string[] }> {
  // Connect without a default database to create it (real MySQL; no-op elsewhere).
  const admin = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
  });
  try {
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS ${config.db.name} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } catch {
    // Protocol stand-ins without database support can ignore this.
  } finally {
    await admin.end().catch(() => undefined);
  }

  await exec(APP_META_DDL);
  const created: string[] = [];
  for (const spec of allTableSpecs()) {
    await exec(createTableSql(spec));
    created.push(spec.table);
  }
  return { database: config.db.name, tables: created };
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
