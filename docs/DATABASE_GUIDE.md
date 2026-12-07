# Database Guide

Everything about the FixFlow MySQL database: where it is configured, how the
tables are defined, how demo data works, and the safety guarantees.

## Quick facts

| Item | Value |
|------|-------|
| DBMS | MySQL 8 (portable SQL; runs on the MySQL wire protocol) |
| Database name | **`fixflow_demo`** (no credentials are printed in this document) |
| Tables | 31 (30 business tables + `app_meta`) |
| Driver | `mysql2` (Node.js), standard connection pool |
| Where configured | `backend/.env` (template: `backend/.env.example`) — `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` |
| Connection file | `backend/src/database/connection.ts` |
| Table definitions | `backend/src/database/schema.ts` → **`database/schema/schema.sql`** (generated, loadable SQL) |
| Migrations | `npm run migrate` (`CREATE TABLE IF NOT EXISTS` only — additive, never destructive) |
| Demo data | `database/demo-data/seedDemoData.ts` (+ `seed_demo_data.sql` generated snapshot) |
| Seeder | `backend/src/database/demoDataService.ts` (`npm run seed` — idempotent) |
| Row counts | `npm run counts` |

## Row layout

Every business table follows the same simple shape (easy to inspect):

```sql
CREATE TABLE <name> (
  id         VARCHAR(64) PRIMARY KEY,   -- stable record id (e.g. cus-0001)
  branch_id  VARCHAR(64),               -- organisation/branch scoping
  created_at VARCHAR(32),               -- ISO-8601 timestamp
  data       TEXT NOT NULL,             -- the full record as JSON
  ...                                   -- a few indexed columns (users.email, users.role …)
);
```

The `data` column holds the complete record (matching
`frontend/src/domain/types.ts`), so the app can load its whole state in one
query pass (`backend/src/database/stateSyncService.ts` `loadState()`).

## Table list (app collection → table)

| Collection | Table | Collection | Table |
|-----------|-------|-----------|-------|
| branches | `branches` | suppliers | `suppliers` |
| users | `users` | purchaseOrders | `purchase_orders` |
| customers | `customers` | goodsReceipts | `goods_receipts` |
| devices | `devices` | sales | `sales` |
| repairs | `repairs` | invoices | `invoices` |
| repairEvents | `repair_events` | payments | `payments` |
| repairParts | `repair_parts` | refunds | `refunds` |
| diagnoses | `diagnoses` | warranties | `warranties` |
| estimates | `estimates` | warrantyClaims | `warranty_claims` |
| approvals | `approvals` | expenses | `expenses` |
| productCategories | `product_categories` | cashSessions | `cash_sessions` |
| products | `products` | notifications | `notifications` |
| inventoryBalances | `inventory_balances` | attachments | `attachments` |
| stockMovements | `stock_movements` | auditLogs | `audit_logs` |
| stockReservations | `stock_reservations` | aiDiagnoses / aiChats | `ai_diagnoses` / `ai_chat_messages` |

Plus `app_meta` (key/value: schema version, seed version…).

## How data gets into MySQL

1. **Demo seeder** (`npm run seed`): writes 343 demo rows with deterministic IDs
   (`cus-0001`, `prd-0001`, `sal-0001`…). It is **idempotent** — a second run
   reports `inserted=0` — and it **never deletes or overwrites** rows. It only
   runs against the configured demo database (`DEMO_DB_NAME` guard).
2. **Application writes** (`POST /api/state`): every UI change is synced to MySQL
   by `syncState()` — a diff of changed collections, upserted per record
   (SELECT then INSERT/UPDATE; portable SQL, no engine-specific syntax).

## Data safety guarantees (verified)

| Guarantee | How it is enforced | Evidence |
|-----------|--------------------|----------|
| No destructive migrations | only `CREATE TABLE IF NOT EXISTS` exists in the code | `grep -ri "drop\|truncate\|delete from" backend/src/database/schema.ts` → none |
| Seeder never deletes | deterministic SELECT-then-INSERT | `node tests/database/dataIntegrityTest.cjs` → 11/11 |
| Idempotent seeding | second run inserts 0 | `npm run seed` twice → `inserted=0 existing=343` |
| No auto-reset on startup | auto-seed only when the database is EMPTY and named as demo | `GET /api/state` → `autoSeed: {"seeded":false,"reason":"database already has records"}` |
| Persistence across restarts | all records in MySQL, not in memory | `docs/evidence/` restart test screenshots; `docs/REGRESSION_TEST_REPORT.md` |

## Demo data overview (343 rows)

2 branches · 7 staff + 12 portal users · 12 customers · 15 devices · 14 repairs
(with events, parts, estimates, approvals) · 16 products (32 stock balances,
35 movements) · 3 suppliers · 2 purchase orders · 16 sales · 22 invoices ·
21 payments · refunds, warranties, claims · 12 expenses · notifications,
attachments, audit logs, AI diagnoses and chat history.

Full per-table counts: run `npm run counts` (see also
[REGRESSION_TEST_REPORT.md](./REGRESSION_TEST_REPORT.md)).

## Useful commands

```bash
cd backend
npm run ping        # is MySQL reachable?
npm run migrate     # create database + tables (safe to re-run)
npm run seed        # insert missing demo rows (never deletes)
npm run seed:check  # is demo data present? (exit 2 = missing)
npm run counts      # row counts per table
npm run db:dump     # regenerate database/schema/schema.sql + seed_demo_data.sql
```

## Backup / restore

- **Export**: `GET /api/state` returns the complete state as JSON (the e2e
  harness saves it under `backups/`), or use `mysqldump fixflow_demo`.
- **Restore**: import the dump into MySQL, or start the API against the restored
  database — nothing overwrites existing rows.

## Development-only local database

`scripts/database/` contains a MySQL-protocol development server
(`mysql_server.py` + `dbctl.sh`) used where system MySQL cannot be installed
(e.g. restricted sandboxes). It stores rows in a local file and speaks the
MySQL wire protocol, so `mysql2` connects to it exactly like real MySQL. The
demo machine uses real MySQL 8 — see [STARTUP_GUIDE.md](./STARTUP_GUIDE.md).
