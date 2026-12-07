# System architecture

| Layer | Connected project | Next.js demo |
|---|---|---|
| Presentation | React/Vite. [ConnectedWorkspace.tsx](<../../frontend/connected/src/app/ConnectedWorkspace.tsx>) and [feature modules](<../../frontend/connected/src/modules>). | React App Router in [page.tsx](../../frontend/src/app/page.tsx) with [feature components](../../frontend/src/components). |
| Business logic | Node HTTP, JWT and [services](../../server/services). Calls [Python inference](../../ai/prediction_api.py) on loopback. | [Route Handlers](../../frontend/src/app/api) with [server services](../../frontend/src/server) and the same Python endpoint. |
| Data | [MySQL migrations](../../database/migrations), [mysql2 connection](../../server/config/mysql-connection.mjs) and optional [private bucket](../../server/config/cloud-storage.mjs). | [Drizzle MySQL schema](../../frontend/src/server/database/schema.ts) and [pool](../../frontend/src/server/database/demo-connection.ts) for the isolated demo schema. |

~~~mermaid
flowchart LR
  C["ConnectedWorkspace.tsx"] -->|"JSON REST + JWT"| N["server/index.mjs and services"]
  J["Next page.tsx"] -->|"Same-origin REST"| H["frontend/src/app/api route.ts"]
  N -->|"mysql2 / transactions"| DB[("Connected MySQL")]
  H -->|"Drizzle / mysql2"| D[("Next demo MySQL")]
  N -->|"POST /predict"| P["prediction_api.py"]
  H -->|"POST /predict"| P
  P --> M["repair_prediction_model.py + JSON artifact"]
  N -->|"Receipt bytes when configured"| G[("Private Cloud Storage")]
~~~

## Workflows in the connected workspace

| Flow | Execution path and state |
|---|---|
| Login | `ConnectedWorkspace.tsx` → `POST /api/login` → `server/index.mjs` → `jwt-and-passwords.mjs` checks the Argon2id hash from `accounts` → signed JWT and role → workspace. |
| Customer registration | `ConnectedWorkspace.tsx` → `POST /api/register` → `server/index.mjs` validates and hashes password → `accounts` customer row → JWT → customer view. |
| Repair request | `ConnectedWorkspace.tsx` → `POST /api/repairs` → `repair-intake.mjs` `createRepair` → `repair_devices`, `repair_jobs` and initial `repair_events` in a transaction → repair reference. |
| AI diagnosis | `ConnectedWorkspace.tsx` → `POST /api/repairs/{id}/diagnosis` → `server/index.mjs` → `prediction_api.py` → `repair_prediction_model.py` `predict` → suggested fault from artifact → saved advice and UI. |
| Cost estimate | Same diagnosis request → `repair_prediction_model.py` selects up to five similar examples for the fault → weighted `estimated_cost_minor` → UI displays currency. |
| Time estimate | Same diagnosis request → `repair_prediction_model.py` weights the examples' durations → `estimated_minutes` → UI displays advisory minutes. |
| Technician allocation | `ConnectedWorkspace.tsx` → `POST /api/repairs/{id}/assignment` → `technician-allocation.mjs` `rankedTechnicians` → shared `allocation.ts` `rankTechnicians` → `repair_assignments` and `repair_jobs.technician_id`. |
| POS checkout | `App.tsx` `POS` as mounted by `ConnectedWorkspace.tsx` → `connected-data.ts` → `POST /api/sales` → `retail.mjs` `checkout` → sales, invoice, payment and inventory in one transaction. |
| Inventory updates | `ProductsPage.tsx` / `StockAdjustmentsPage.tsx` → `POST /api/catalog/{id}/adjust` → `catalog.mjs` → `operations-store.mjs` `moveStock` → quantity and movement records. Sales and receipts use related transaction helpers. |
| Invoice generation | `ConnectedCommerce.tsx` → `POST /api/repairs/{id}/invoice` → `commerce.mjs` `issueRepairInvoice` → `repair_invoices` using labour, parts, discount and the job state. Quotation conversion passes through `repair-documents.mjs`. |
| Payment recording | `ConnectedCommerce.tsx` → `POST /api/repairs/{id}/payments` → `commerce.mjs` validates amount and balance → `invoice_payments` → updated amount due. |
| Customer tracking | `ConnectedWorkspace.tsx` → `GET /api/repairs` and `GET /api/repairs/{id}/history` → `server/index.mjs` checks ownership → `repair_jobs` and `repair_events` → timeline. |
| AI chatbot | `Copilot.tsx` → `POST /api/copilot/conversations/{id}/messages` → `copilot.mjs` → scoped data or Python advice → `copilot_messages` → response and reviewable action draft when applicable. |
| Cloud receipt | `ExpensesPage.tsx` → `expenseReceipts.ts` → `POST /api/expenses/{id}/receipt` → `expense-receipts.mjs` validates administrator and file → `cloud-storage.mjs` writes the private object → metadata row. |

Read [CODEBASE_GUIDE.md](./CODEBASE_GUIDE.md) for links to the exact feature files and routes. The two MySQL workspaces manage separate schemas. The browser-local prototype remains runnable from the Figma Make package.
