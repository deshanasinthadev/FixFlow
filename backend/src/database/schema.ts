/**
 * Portable MySQL DDL.
 *
 * The schema deliberately uses only SQL that runs on MySQL 8.x AND on the
 * sandbox MySQL-protocol server (mysql-mimic + DuckDB): VARCHAR/TEXT columns,
 * ISO-8601 timestamps as VARCHAR(32) (lexicographically sortable), and app-level
 * upserts (SELECT then INSERT/UPDATE) instead of engine-specific upsert syntax.
 *
 * Row layout for every business collection:
 *   id          VARCHAR(64)  PRIMARY KEY  — stable demo record id (e.g. cus-0001)
 *   branch_id   VARCHAR(64)              — organisation/tenant scoping
 *   created_at  VARCHAR(32)              — ISO-8601
 *   data        TEXT                     — full record as JSON (source of truth)
 * plus a few real columns on tables that are queried directly (users, ai_*).
 */

export interface TableSpec {
  /** Database collection key (as used by the app state). */
  collection: string;
  /** SQL table name. */
  table: string;
  /** Extra columns beyond (id, branch_id, created_at, data). */
  extra?: string[];
}

export const COLLECTION_TABLES: TableSpec[] = [
  { collection: "branches", table: "branches" },
  { collection: "users", table: "users", extra: ["email VARCHAR(190)", "role VARCHAR(32)", "password_hash VARCHAR(255)"] },
  { collection: "customers", table: "customers" },
  { collection: "devices", table: "devices" },
  { collection: "repairs", table: "repairs" },
  { collection: "repairEvents", table: "repair_events" },
  { collection: "repairParts", table: "repair_parts" },
  { collection: "diagnoses", table: "diagnoses" },
  { collection: "estimates", table: "estimates" },
  { collection: "approvals", table: "approvals" },
  { collection: "categories", table: "product_categories" },
  { collection: "products", table: "products" },
  { collection: "inventory", table: "inventory_balances" },
  { collection: "stockMovements", table: "stock_movements" },
  { collection: "stockReservations", table: "stock_reservations" },
  { collection: "suppliers", table: "suppliers" },
  { collection: "purchaseOrders", table: "purchase_orders" },
  { collection: "goodsReceipts", table: "goods_receipts" },
  { collection: "sales", table: "sales" },
  { collection: "invoices", table: "invoices" },
  { collection: "payments", table: "payments" },
  { collection: "refunds", table: "refunds" },
  { collection: "warranties", table: "warranties" },
  { collection: "warrantyClaims", table: "warranty_claims" },
  { collection: "expenses", table: "expenses" },
  { collection: "cashSessions", table: "cash_sessions" },
  { collection: "notifications", table: "notifications" },
  { collection: "attachments", table: "attachments" },
  { collection: "auditLogs", table: "audit_logs" },
];

/** Tables outside the synced app state (AI module persistence). */
export const EXTRA_TABLES: TableSpec[] = [
  { collection: "aiDiagnoses", table: "ai_diagnoses", extra: ["repair_id VARCHAR(64)"] },
  { collection: "aiChats", table: "ai_chat_messages", extra: ["user_id VARCHAR(64)"] },
];

export function createTableSql(spec: TableSpec): string {
  const extras = (spec.extra ?? []).map((col) => `,\n  ${col}`).join("");
  return `CREATE TABLE IF NOT EXISTS ${spec.table} (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64),
  created_at VARCHAR(32),
  data TEXT NOT NULL${extras}
)`;
}

export const APP_META_DDL = `CREATE TABLE IF NOT EXISTS app_meta (
  meta_key VARCHAR(64) PRIMARY KEY,
  meta_value TEXT NOT NULL,
  updated_at VARCHAR(32) NOT NULL
)`;

export function allTableSpecs(): TableSpec[] {
  return [...COLLECTION_TABLES, ...EXTRA_TABLES];
}

export function tableForCollection(collection: string): TableSpec {
  const spec = allTableSpecs().find((item) => item.collection === collection);
  if (!spec) throw new Error(`No table mapping for collection "${collection}"`);
  return spec;
}

/**
 * Database migration — creates the database and every table if missing.
 * Idempotent: only additive DDL (CREATE TABLE IF NOT EXISTS), never destructive.
 * Run with: npm run migrate
 */
export async function migrate(): Promise<{ database: string; tables: string[] }> {
  const mysql = (await import("mysql2/promise")).default;
  const { config } = await import("../config/appConfig.js");
  const { exec } = await import("./connection.js");

  // Connect without a default database so we can create it (real MySQL).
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
