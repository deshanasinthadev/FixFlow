# File Migration Map

Every file moved or renamed during the beginner-friendly restructuring
(2026-12-07). Git preserved full history for all moves (`git mv`).

## Top-level folders

| Old path | New path | Reason |
|----------|----------|--------|
| `FixFlow UI Design/` | `frontend/` | Clear name: "where is the frontend?" |
| `server/` | `backend/` | Clear name: "where is the backend?" |
| `ai-service/` | `ai/` | Clear name: "where is the AI code?" |
| `tools/e2e/` | `tests/e2e/` | Tests belong in `tests/` |
| `tools/dbctl.sh` | `scripts/database/dbctl.sh` | Helper script |
| `tools/mysql_server.py` | `scripts/database/mysql_server.py` | Helper script |
| `tools/probe.cjs` | `scripts/diagnostics/probe.cjs` | Helper script |
| `tools/stop_services.sh` | `scripts/stop_services.sh` | Helper script |
| `backend/` (Firebase functions) | `docs/legacy/firebase-backend/` | Unused legacy implementation, archived (folder name `backend/` freed for the real Node.js backend) |
| `workers/` (Cloudflare) | `docs/legacy/cloudflare-workers/` | Unused legacy implementation, archived |
| `deploy.sh` | `docs/legacy/deploy.sh` | Legacy Firebase deployment script |
| `DEPLOYMENT_PLAN.md` | `docs/legacy/DEPLOYMENT_PLAN.md` | Stale planning doc (Firestore era) |
| `ENVIRONMENT_SETUP.md` | `docs/legacy/ENVIRONMENT_SETUP.md` | Stale planning doc |
| `docs/DATABASE-PLAN.md` | `docs/legacy/DATABASE-PLAN.md` | Stale Firestore database plan |

## Frontend (`FixFlow UI Design/src/` → `frontend/src/`)

| Old path | New path |
|----------|----------|
| `src/modules/records/RecordPages.tsx` (18 pages, 1 file) | split into `src/pages/InventoryPage.tsx`, `MovementsPage.tsx`, `SuppliersPage.tsx`, `PurchaseOrdersPage.tsx`, `CustomersPage.tsx`, `DevicesPage.tsx`, `FinancePage.tsx`, `ExpensesPage.tsx`, `InvoicesPage.tsx`, `PaymentsPage.tsx`, `ReturnsPage.tsx`, `WarrantiesPage.tsx`, `ClaimsPage.tsx`, `ReportsPage.tsx`, `NotificationsPage.tsx`, `BranchesPage.tsx`, `StaffPage.tsx`, `AuditPage.tsx`, `SettingsPage.tsx` |
| `src/modules/records/shared.tsx` | `src/components/RecordsView.tsx` (+ shared `money`/`statusBadge` helpers) |
| `src/modules/dashboard/DashboardPage.tsx` | `src/pages/DashboardPage.tsx` |
| `src/modules/auth/LoginPage.tsx` | `src/pages/LoginPage.tsx` |
| `src/modules/pos/POSPage.tsx` | `src/pages/POSPage.tsx` |
| `src/modules/sales/SalesPage.tsx` | `src/pages/SalesPage.tsx` |
| `src/modules/ai/AIAssistantPage.tsx` | `src/pages/AIAssistantPage.tsx` |
| `src/modules/ai/AIDiagnosisPage.tsx` | `src/pages/AIDiagnosisPage.tsx` |
| `src/modules/portal/PortalPage.tsx` | `src/pages/PortalPage.tsx` |
| `src/modules/repairs/RepairsPage.tsx` | `src/pages/RepairsPage.tsx` |
| `src/modules/repairs/RepairBoardPage.tsx` | `src/pages/RepairBoardPage.tsx` |
| `src/modules/repairs/RepairIntakePage.tsx` | `src/pages/RepairIntakePage.tsx` |
| `src/modules/repairs/RepairDetailPage.tsx` | `src/pages/RepairDetailPage.tsx` |
| `src/modules/repairs/shared.ts` | `src/pages/repairHelpers.ts` |
| `src/index.css` | `src/styles/index.css` |
| `src/components/layout/AppShell.tsx` | `src/layouts/AppShell.tsx` |
| `src/utils/format.ts` | `src/lib/format.ts` |
| `src/persistence/seedData.ts` | `database/demo-data/seedDemoData.ts` (shared with backend) |
| `src/persistence/storage.ts` | `docs/legacy/frontend-localstorage-persistence.ts` (dead code — replaced by the MySQL API; archived for reference) |

Kept in place (already clear): `src/App.tsx`, `src/app/` (store, router, navigation),
`src/components/ui/`, `src/components/charts.tsx`, `src/domain/`, `src/services/`,
`src/lib/auth.tsx`.

## Backend (`server/src/` → `backend/src/`)

| Old path | New path |
|----------|----------|
| `src/index.ts` | split into `src/server.ts` (entry) + `src/routes/systemRoutes.ts`, `authRoutes.ts`, `stateRoutes.ts`, `businessRoutes.ts`, `aiRoutes.ts` (+ new `aiRoutes` ML endpoints) |
| `src/config.ts` | `src/config/appConfig.ts` |
| `src/db.ts` | `src/database/connection.ts` (migrate() moved to schema.ts) |
| `src/schema.ts` | `src/database/schema.ts` |
| `src/state.ts` | `src/database/stateSyncService.ts` |
| `src/seed.ts` | `src/database/demoDataService.ts` |
| `src/auth.ts` | `src/authentication/authService.ts` (upgraded to standard JWT) |
| `src/aiClient.ts` | `src/services/aiService.ts` (+ ML prediction client functions) |
| — (new) | `src/services/fileStorageService.ts` (cloud storage adapter) |
| `src/cli.ts` | `src/cli.ts` (kept; new `db:dump` command) |

## AI (`ai-service/` → `ai/`)

| Old path | New path |
|----------|----------|
| `ai-service/app.py` | `ai/app.py` (rule engine preserved; + ML endpoints and `ml` block in `/diagnose`) |
| `ai-service/requirements.txt` | `ai/requirements.txt` (+ scikit-learn, pandas, numpy, joblib) |
| — (new) | `ai/datasets/`, `ai/training/`, `ai/models/`, `ai/evaluation/`, `ai/fault_prediction.py`, `ai/cost_prediction.py`, `ai/time_prediction.py` |

## Database (new folder)

| File | Origin |
|------|--------|
| `database/demo-data/seedDemoData.ts` | moved from `FixFlow UI Design/src/persistence/seedData.ts` |
| `database/schema/schema.sql` | generated by `npm run db:dump` from `backend/src/database/schema.ts` |
| `database/demo-data/seed_demo_data.sql` | generated by `npm run db:dump` from the demo dataset |

## Deleted (dead code, preserved in git history)

| File | Why |
|------|-----|
| `FixFlow UI Design/src/lib/firebase.ts` | Firebase was never configured; replaced by MySQL auth (removed in the earlier demo-data fix) |
| `frontend/package.json` → `firebase` dependency | no code imports it anymore |

## Reference updates after moving

All imports, script paths and configuration were updated:
`frontend/vite.config.ts` (fs.allow for `../database`), `frontend/src/main.tsx`,
`backend/src/**` imports, `backend/package.json` scripts, `START_DEMO.bat`,
`start_demo.sh`, `tests/` paths, `.gitignore`. Verified by `npm run typecheck`
(zero errors), backend `tsc --noEmit` (zero errors) and the full test suites.
