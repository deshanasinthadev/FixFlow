import { getPool, q } from "./connection.js";
import { COLLECTION_TABLES, EXTRA_TABLES, tableForCollection } from "./schema.js";

/**
 * State assembly and persistence.
 *
 * The app state (see `Database` in the frontend domain types) is stored in one
 * MySQL table per collection. Every record keeps its full JSON document in
 * `data`; `id`, `branch_id` and `created_at` are duplicated into real columns
 * for SQL-level counting and filtering.
 *
 * Write policy (the reason demo data can never disappear again):
 *  - `syncState` is UPSERT-ONLY. Rows missing from a payload are left alone, so
 *    a buggy or partial client can never wipe the database.
 *  - The seeder only INSERTS rows whose id does not exist yet. It never
 *    overwrites or deletes existing rows.
 */

export type Row = Record<string, any>;
export type AppDatabase = Record<string, any>;

function json(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function branchOf(record: Row): string | null {
  return record?.branchId ?? record?.homeBranchId ?? record?.audience?.branchId ?? null;
}

function createdAtOf(record: Row): string | null {
  return (
    record?.createdAt ?? record?.registeredAt ?? record?.openedAt ?? record?.receivedAt ?? record?.date ?? record?.submittedAt ?? null
  );
}

/** Reads every table back into the app `Database` shape. */
export async function loadState(): Promise<{ schemaVersion: number; db: AppDatabase }> {
  const db: AppDatabase = {
    business: {},
    sequences: {},
  };
  for (const spec of COLLECTION_TABLES) {
    const rows = await q(`SELECT data FROM ${spec.table} ORDER BY id`);
    db[spec.collection] = rows.map((row) => JSON.parse(row.data));
  }
  const metaRows = await q("SELECT meta_key, meta_value FROM app_meta");
  const meta = new Map(metaRows.map((row) => [row.meta_key, row.meta_value]));
  if (meta.has("business")) db.business = JSON.parse(meta.get("business") as string);
  if (meta.has("sequences")) db.sequences = JSON.parse(meta.get("sequences") as string);
  return { schemaVersion: 1, db };
}

export async function upsertMeta(key: string, value: unknown): Promise<void> {
  const now = new Date().toISOString();
  const existing = await q("SELECT meta_key FROM app_meta WHERE meta_key = ?", [key]);
  if (existing.length === 0) {
    await q("INSERT INTO app_meta (meta_key, meta_value, updated_at) VALUES (?, ?, ?)", [key, json(value), now]);
  } else {
    await q("UPDATE app_meta SET meta_value = ?, updated_at = ? WHERE meta_key = ?", [json(value), now, key]);
  }
}

export async function getMeta<T = unknown>(key: string): Promise<T | null> {
  const rows = await q("SELECT meta_value FROM app_meta WHERE meta_key = ?", [key]);
  return rows.length ? (JSON.parse(rows[0].meta_value) as T) : null;
}

export interface SyncSummary {
  inserted: number;
  updated: number;
  unchanged: number;
}

/**
 * Persists a full app-state payload: every present record is inserted or
 * updated; rows that are absent from the payload are deliberately left
 * untouched (upsert-only). Runs in one transaction on servers that support it.
 */
export async function syncState(db: AppDatabase): Promise<SyncSummary> {
  const summary: SyncSummary = { inserted: 0, updated: 0, unchanged: 0 };
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction().catch(() => undefined);
    for (const spec of COLLECTION_TABLES) {
      const records: Row[] = Array.isArray(db[spec.collection]) ? db[spec.collection] : [];
      const [existingRows] = await conn.query(`SELECT id, data FROM ${spec.table}`);
      const existing = new Map<string, string>(
        (existingRows as Row[]).map((row) => [row.id, row.data as string]),
      );
      for (const record of records) {
        const id = record?.id;
        if (typeof id !== "string" || id.length === 0) continue;
        const payload = json(record);
        const previous = existing.get(id);
        if (previous === undefined) {
          await conn.query(
            `INSERT INTO ${spec.table} (id, branch_id, created_at, data) VALUES (?, ?, ?, ?)`,
            [id, branchOf(record), createdAtOf(record), payload],
          );
          summary.inserted += 1;
        } else if (previous !== payload) {
          await conn.query(`UPDATE ${spec.table} SET branch_id = ?, created_at = ?, data = ? WHERE id = ?`, [
            branchOf(record),
            createdAtOf(record),
            payload,
            id,
          ]);
          summary.updated += 1;
        } else {
          summary.unchanged += 1;
        }
      }
    }
    await upsertMeta("business", db.business ?? {});
    await upsertMeta("sequences", db.sequences ?? {});
    await conn.commit().catch(() => undefined);
    return summary;
  } catch (error) {
    await conn.rollback().catch(() => undefined);
    throw error;
  } finally {
    conn.release();
  }
}

/** Per-table row counts — the evidence endpoint and the seeder check. */
export async function tableCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const spec of [...COLLECTION_TABLES, ...EXTRA_TABLES]) {
    try {
      const rows = await q(`SELECT COUNT(*) AS n FROM ${spec.table}`);
      counts[spec.table] = Number(rows[0]?.n ?? 0);
    } catch {
      counts[spec.table] = -1;
    }
  }
  try {
    const rows = await q("SELECT COUNT(*) AS n FROM app_meta");
    counts.app_meta = Number(rows[0]?.n ?? 0);
  } catch {
    counts.app_meta = -1;
  }
  return counts;
}

export async function collectionCount(collection: string): Promise<number> {
  const spec = tableForCollection(collection);
  const rows = await q(`SELECT COUNT(*) AS n FROM ${spec.table}`);
  return Number(rows[0]?.n ?? 0);
}

/** Reads one table as parsed JSON rows (used by the AI module persistence). */
export async function readTable(table: string, where?: string, params: unknown[] = []): Promise<Row[]> {
  const sql = where ? `SELECT * FROM ${table} WHERE ${where} ORDER BY created_at, id` : `SELECT * FROM ${table} ORDER BY created_at, id`;
  const rows = await q(sql, params);
  return rows.map((row) => ({
    ...row,
    data: typeof row.data === "string" ? JSON.parse(row.data) : row.data,
  }));
}

export async function insertRecord(
  table: string,
  record: Row,
  extra: Row = {},
): Promise<void> {
  const columns = ["id", "branch_id", "created_at", "data", ...Object.keys(extra)];
  const values = [record.id, branchOf(record), createdAtOf(record), json(record), ...Object.values(extra)];
  const placeholders = columns.map(() => "?").join(", ");
  await q(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`, values);
}

export async function updateRecordData(table: string, id: string, record: Row): Promise<void> {
  await q(`UPDATE ${table} SET data = ? WHERE id = ?`, [json(record), id]);
}
