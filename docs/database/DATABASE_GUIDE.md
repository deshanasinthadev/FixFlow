# Database guide

## Connected MySQL workspace

[mysql-connection.mjs](../../server/config/mysql-connection.mjs) creates a `mysql2` pool using the `MYSQL_*` settings in [server/.env.example](../../server/.env.example). Its `migrate` function applies the three SQL files in sequence and upgrades older status enums to support cancellations. The frontend calls REST. Node issues SQL and owns the transaction boundaries.

| SQL file | Tables and keys |
|---|---|
| [001-core.sql](../../database/migrations/001-core.sql) | `accounts.id` → `repair_devices.customer_id` → `repair_jobs.device_id`. Jobs link to timeline events, assignments, suggestions, reviews, chat, checks and invoices. `invoice_payments.invoice_id` links payments to repair invoices. |
| [002-operations.sql](../../database/migrations/002-operations.sql) | Product details, suppliers, purchasing, stock sources, point of sale, cash sessions, quotes, warranty and expense tables. Sale lines link to their sales and parts. A refund references one sale. Expense reversals reference the original expense. |
| [003-expense-receipts.sql](../../database/migrations/003-expense-receipts.sql) | `operation_expense_receipts.expense_id` is both a primary key and a foreign key to the expense. One file per expense. MySQL keeps its private object key, filename, type and uploader account. |

Queries live near their business rules in [server/services](../../server/services) and the main [request router](../../server/index.mjs). Most user values go through prepared SQL parameters. [retail.mjs](../../server/services/retail.mjs) illustrates a checkout transaction across sale, stock, billing and payment records. [operations-store.mjs](../../server/services/operations-store.mjs) has common validation, audit and inventory movement helpers.

## Demo records and seed commands

- Connected demo fixtures start with [demo-catalog.mjs](../../database/demo-data/demo-catalog.mjs). [demo-fixtures.mjs](../../database/demo-data/demo-fixtures.mjs) builds accounts, devices and repairs. [demo-operations.mjs](../../database/demo-data/demo-operations.mjs) adds commercial workflows. [demo-seed.mjs](../../server/demo-seed.mjs) checks schema ownership and uses an advisory lock. Use `demo:check` for existing data. The legacy reset command replaces synthetic records and should only be used deliberately in a disposable sandbox.
- Next has its own [Drizzle MySQL schema](../../frontend/src/server/database/schema.ts), [connection](../../frontend/src/server/database/demo-connection.ts) and [seed script](../../frontend/scripts/seed-demo-database.mjs). The seed script generates real InnoDB table definitions, including foreign keys and uniqueness constraints, from the schema and its relationship declarations. The empty Drizzle journal carries no deployed migrations. [seed-demo-records.mjs](../../frontend/scripts/seed-demo-records.mjs) populates the isolated schema once.
- The Figma prototype stores sample data with [Dexie](<../../frontend/connected/src/db/dexie.ts>), defined in its [IndexedDB schema](<../../frontend/connected/src/db/schema.ts>) and populated by [seed.ts](<../../frontend/connected/src/db/seed.ts>) and [seedBusiness.ts](<../../frontend/connected/src/db/seedBusiness.ts>). It uses a different record store and ID space. Start the connected build to use MySQL.

The preservation check compared exact per-table counts and row digests in the three configured local MySQL schemas. The full counts and backup details are in the [regression report](../testing/REGRESSION_TEST_REPORT.md). The database backup is outside Git.
