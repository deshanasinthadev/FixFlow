# File migration map

Use this list when following an older tutorial or Git commit. The map includes every moved Git file and the two untracked Next browser/API scripts already present in the working tree.

| Old path | New path |
|---|---|
| `FixFlow UI Design/scripts/browser-smoke.mjs` | [`tests/browser/browser-smoke.mjs`](tests/browser/browser-smoke.mjs) |
| `FixFlow UI Design/scripts/operations-browser.mjs` | [`tests/browser/connected-operations.mjs`](tests/browser/connected-operations.mjs) |
| `ml/.gitignore` | [`ai/.gitignore`](ai/.gitignore) |
| `ml/demo_model.py` | [`ai/train_demo_model.py`](ai/train_demo_model.py) |
| `ml/model.py` | [`ai/repair_prediction_model.py`](ai/repair_prediction_model.py) |
| `ml/service.py` | [`ai/prediction_api.py`](ai/prediction_api.py) |
| `ml/test_model.py` | [`ai/test_repair_prediction.py`](ai/test_repair_prediction.py) |
| `Next FixFlow/.env.example` | [`frontend/.env.example`](frontend/.env.example) |
| `Next FixFlow/.gitignore` | [`frontend/.gitignore`](frontend/.gitignore) |
| `Next FixFlow/drizzle/meta/_journal.json` | [`frontend/drizzle/meta/_journal.json`](frontend/drizzle/meta/_journal.json) |
| `Next FixFlow/eslint.config.mjs` | [`frontend/eslint.config.mjs`](frontend/eslint.config.mjs) |
| `Next FixFlow/next.config.ts` | [`frontend/next.config.ts`](frontend/next.config.ts) |
| `Next FixFlow/package-lock.json` | [`frontend/package-lock.json`](frontend/package-lock.json) |
| `Next FixFlow/package.json` | [`frontend/package.json`](frontend/package.json) |
| `Next FixFlow/postcss.config.mjs` | [`frontend/postcss.config.mjs`](frontend/postcss.config.mjs) |
| `Next FixFlow/scripts/api-check.mjs` | [`tests/backend/next-demo-api.mjs`](tests/backend/next-demo-api.mjs) |
| `Next FixFlow/scripts/browser-check.mjs` | [`tests/browser/next-demo.mjs`](tests/browser/next-demo.mjs) |
| `Next FixFlow/scripts/seed-records.mjs` | [`frontend/scripts/seed-demo-records.mjs`](frontend/scripts/seed-demo-records.mjs) |
| `Next FixFlow/scripts/seed.mjs` | [`frontend/scripts/seed-demo-database.mjs`](frontend/scripts/seed-demo-database.mjs) |
| `Next FixFlow/src/app/api/ai/route.ts` | [`frontend/src/app/api/ai/route.ts`](frontend/src/app/api/ai/route.ts) |
| `Next FixFlow/src/app/api/checkout/route.ts` | [`frontend/src/app/api/checkout/route.ts`](frontend/src/app/api/checkout/route.ts) |
| `Next FixFlow/src/app/api/dashboard/route.ts` | [`frontend/src/app/api/dashboard/route.ts`](frontend/src/app/api/dashboard/route.ts) |
| `Next FixFlow/src/app/api/data/route.ts` | [`frontend/src/app/api/data/route.ts`](frontend/src/app/api/data/route.ts) |
| `Next FixFlow/src/app/api/health/route.ts` | [`frontend/src/app/api/health/route.ts`](frontend/src/app/api/health/route.ts) |
| `Next FixFlow/src/app/api/refund/route.ts` | [`frontend/src/app/api/refund/route.ts`](frontend/src/app/api/refund/route.ts) |
| `Next FixFlow/src/app/globals.css` | [`frontend/src/app/globals.css`](frontend/src/app/globals.css) |
| `Next FixFlow/src/app/layout.tsx` | [`frontend/src/app/layout.tsx`](frontend/src/app/layout.tsx) |
| `Next FixFlow/src/app/page.tsx` | [`frontend/src/app/page.tsx`](frontend/src/app/page.tsx) |
| `Next FixFlow/src/components/mod-ai.tsx` | [`frontend/src/components/AIPages.tsx`](frontend/src/components/AIPages.tsx) |
| `Next FixFlow/src/components/mod-dashboard.tsx` | [`frontend/src/components/DashboardPage.tsx`](frontend/src/components/DashboardPage.tsx) |
| `Next FixFlow/src/components/mod-finance.tsx` | [`frontend/src/components/FinancePages.tsx`](frontend/src/components/FinancePages.tsx) |
| `Next FixFlow/src/components/mod-inventory.tsx` | [`frontend/src/components/InventoryPages.tsx`](frontend/src/components/InventoryPages.tsx) |
| `Next FixFlow/src/components/mod-ops.tsx` | [`frontend/src/components/RepairAndCustomerPages.tsx`](frontend/src/components/RepairAndCustomerPages.tsx) |
| `Next FixFlow/src/components/mod-sales.tsx` | [`frontend/src/components/SalesPages.tsx`](frontend/src/components/SalesPages.tsx) |
| `Next FixFlow/src/components/mod-system.tsx` | [`frontend/src/components/SystemPages.tsx`](frontend/src/components/SystemPages.tsx) |
| `Next FixFlow/src/components/shell.tsx` | [`frontend/src/components/WorkspaceLayout.tsx`](frontend/src/components/WorkspaceLayout.tsx) |
| `Next FixFlow/src/components/ui.tsx` | [`frontend/src/components/SharedControls.tsx`](frontend/src/components/SharedControls.tsx) |
| `Next FixFlow/src/db/demo-pool.ts` | [`frontend/src/server/database/demo-connection.ts`](frontend/src/server/database/demo-connection.ts) |
| `Next FixFlow/src/db/http.ts` | [`frontend/src/server/http.ts`](frontend/src/server/http.ts) |
| `Next FixFlow/src/db/index.ts` | [`frontend/src/server/database/index.ts`](frontend/src/server/database/index.ts) |
| `Next FixFlow/src/db/reporting.ts` | [`frontend/src/server/reporting-service.ts`](frontend/src/server/reporting-service.ts) |
| `Next FixFlow/src/db/sales.ts` | [`frontend/src/server/sales-service.ts`](frontend/src/server/sales-service.ts) |
| `Next FixFlow/src/db/schema.ts` | [`frontend/src/server/database/schema.ts`](frontend/src/server/database/schema.ts) |
| `Next FixFlow/src/lib/store.tsx` | [`frontend/src/lib/workspace-provider.tsx`](frontend/src/lib/workspace-provider.tsx) |
| `Next FixFlow/src/lib/utils.ts` | [`frontend/src/lib/utils.ts`](frontend/src/lib/utils.ts) |
| `Next FixFlow/tsconfig.json` | [`frontend/tsconfig.json`](frontend/tsconfig.json) |
| `server/001-core.sql` | [`database/migrations/001-core.sql`](database/migrations/001-core.sql) |
| `server/002-operations.sql` | [`database/migrations/002-operations.sql`](database/migrations/002-operations.sql) |
| `server/auth.mjs` | [`server/authentication/jwt-and-passwords.mjs`](server/authentication/jwt-and-passwords.mjs) |
| `server/auth.test.mjs` | [`server/tests/auth.test.mjs`](server/tests/auth.test.mjs) |
| `server/catalog.mjs` | [`server/services/catalog.mjs`](server/services/catalog.mjs) |
| `server/commerce.mjs` | [`server/services/commerce.mjs`](server/services/commerce.mjs) |
| `server/commerce.test.mjs` | [`server/tests/commerce.test.mjs`](server/tests/commerce.test.mjs) |
| `server/copilot-language.mjs` | [`server/services/copilot-language.mjs`](server/services/copilot-language.mjs) |
| `server/copilot-provider.mjs` | [`server/services/copilot-provider.mjs`](server/services/copilot-provider.mjs) |
| `server/copilot.mjs` | [`server/services/copilot.mjs`](server/services/copilot.mjs) |
| `server/copilot.test.mjs` | [`server/tests/copilot.test.mjs`](server/tests/copilot.test.mjs) |
| `server/customers.mjs` | [`server/services/customers.mjs`](server/services/customers.mjs) |
| `server/database.mjs` | [`server/config/mysql-connection.mjs`](server/config/mysql-connection.mjs) |
| `server/demo-catalog.mjs` | [`database/demo-data/demo-catalog.mjs`](database/demo-data/demo-catalog.mjs) |
| `server/demo-fixtures.mjs` | [`database/demo-data/demo-fixtures.mjs`](database/demo-data/demo-fixtures.mjs) |
| `server/demo-operations.mjs` | [`database/demo-data/demo-operations.mjs`](database/demo-data/demo-operations.mjs) |
| `server/finance.mjs` | [`server/services/finance.mjs`](server/services/finance.mjs) |
| `server/integration.test.mjs` | [`server/tests/integration.test.mjs`](server/tests/integration.test.mjs) |
| `server/operations-store.mjs` | [`server/services/operations-store.mjs`](server/services/operations-store.mjs) |
| `server/purchasing.mjs` | [`server/services/purchasing.mjs`](server/services/purchasing.mjs) |
| `server/repair-documents.mjs` | [`server/services/repair-documents.mjs`](server/services/repair-documents.mjs) |
| `server/repair-intake.mjs` | [`server/services/repair-intake.mjs`](server/services/repair-intake.mjs) |
| `server/repair-progress.mjs` | [`server/services/repair-progress.mjs`](server/services/repair-progress.mjs) |
| `server/retail.mjs` | [`server/services/retail.mjs`](server/services/retail.mjs) |
| `server/technician-allocation.mjs` | [`server/services/technician-allocation.mjs`](server/services/technician-allocation.mjs) |

The ignored Next environment moved from `Next FixFlow/.env.local` to `frontend/.env.local`. The synthetic Python artifact moved from `ml/artifacts/demo-model.json` to `ai/artifacts/demo-model.json`. These paths are for local settings and generated files.

The original Figma Make project still has its package root at [FixFlow UI Design](<FixFlow UI Design/>). Next keeps `src/app` and the framework-required route, page and layout filenames. The standalone API keeps `server/index.mjs` as its launch file, and its existing private MySQL path under `server/.demo-runtime` remains valid.
