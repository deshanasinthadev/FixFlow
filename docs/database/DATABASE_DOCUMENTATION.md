# Database documentation

The connected workspace uses `database/migrations/001-core.sql` with MySQL InnoDB. Startup applies additive `CREATE TABLE IF NOT EXISTS` statements. The local demo keeps its Dexie schema and existing records. No automatic data import or migration between the two stores was run.

```mermaid
erDiagram
  ACCOUNTS ||--o{ REPAIR_DEVICES : owns
  REPAIR_DEVICES ||--o{ REPAIR_JOBS : records
  ACCOUNTS o|--o{ REPAIR_JOBS : handles
  REPAIR_JOBS ||--o{ REPAIR_EVENTS : tracks
  REPAIR_JOBS ||--o{ REPAIR_ASSIGNMENTS : assigns
  REPAIR_JOBS ||--o{ DIAGNOSTIC_SUGGESTIONS : analyzes
  ACCOUNTS ||--o| TECHNICIAN_CAPACITY : configures
  REPAIR_JOBS ||--o{ CUSTOMER_NOTIFICATIONS : triggers
  REPAIR_JOBS ||--o{ SUPPORT_MESSAGES : contains
  SUPPORT_MESSAGES ||--o{ SUPPORT_MESSAGE_READS : tracks
  ACCOUNTS ||--o{ SUPPORT_MESSAGE_READS : acknowledges
  REPAIR_JOBS ||--o{ REPAIR_CHECKS : tests
  REPAIR_JOBS ||--o{ DIAGNOSIS_REVIEWS : reviews
  INVENTORY_PARTS ||--o{ INVENTORY_MOVEMENTS : moves
  REPAIR_JOBS o|--o{ INVENTORY_MOVEMENTS : uses
  REPAIR_JOBS ||--o| REPAIR_INVOICES : bills
  REPAIR_INVOICES ||--o{ INVOICE_PAYMENTS : receives
```

Account IDs and job IDs are UUIDs. History, notifications, messages, and decisions use increasing keys for order. SQL foreign keys associate records with actors, devices and repairs. Node wraps intake, status progression plus notification, allocation, parts usage, invoicing and payment balance checks in transactions. An invoice uses the captured price of each fitted part. The invoice row is locked when recording payments, and a reference can only be recorded once per invoice.

Use a separate MySQL schema for testing. No server was listening on 127.0.0.1:3306 during verification, so no migration or rollback was executed on MySQL.
