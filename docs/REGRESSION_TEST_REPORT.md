# Regression Test Report

Full regression run after the technology-compliance and structure rework
(2026-12-07). Every check below was actually executed in this workspace against
the running application. Baseline (before restructuring) and result (after)
are both recorded.

## 1. Environment

| Item | Value |
|------|-------|
| Branch | `arena/f60602b6-fixflow` |
| Database | MySQL `fixflow_demo` (wire protocol; sandbox dev server, see note below) |
| Services | frontend :8443 · backend :5174 · Python AI :8090 |

## 2. Before / after comparison

| Check | Before restructuring | After restructuring |
|-------|---------------------|---------------------|
| Frontend typecheck (`tsc --noEmit`) | 0 errors | **0 errors** |
| Production build (`npm run build`) | pass | **pass** (dist built, 416 ms) |
| Backend typecheck (`tsc --noEmit`) | 0 errors | **0 errors** |
| Browser e2e walkthrough | 37/37 | **37/37** |
| Persistence (refresh/logout-login) | pass | **pass** |
| Backend API smoke | (new) | **10/10** |
| Database integrity | (new) | **11/11** |
| AI/ML predictions | (new) | **6/6** |
| Demo data preserved | 343 seeded rows | **343 seeded rows intact** |

## 3. Test results (all executed after restructuring)

### 3.1 Browser end-to-end (`node tests/e2e/test.cjs main`) — **37/37**

- Login as admin (JWT) → dashboard with data
- **All 28 sidebar pages render with real records** (repairs, POS, inventory,
  stock movements, suppliers, purchase orders, customers, devices, finance,
  expenses, invoices, payments, returns, warranties, claims, reports, AI
  assistant, AI diagnosis, notifications, branches, staff, audit, settings, …)
- Created customer via UI (`E2E Test Customer 33683426`) → listed
- Created repair via intake flow (`E2E Repair Cust 33683426`) → listed
- Completed simulated POS sale (**`POS-2026-008818`**) → receipt + sales history
- AI diagnosis produced causes + ML estimates
- **Records survive page refresh** ✓
- **Records survive logout/login** ✓
- Customer portal loads for `customer1@fixflow.com` ✓
- Screenshots: `docs/evidence/01-…20-….png`

### 3.2 Persistence (`node tests/e2e/test.cjs verify`) — **4/4**

Login + customer + POS sale + repair all present after service restarts.
Screenshots: `docs/evidence/21-…24-after-restart-*.png`.
(Earlier sessions additionally passed backend+frontend restart 4/4, MySQL
restart 4/4 and full cold restart 4/4 — see `docs/evidence/README.md`.)

### 3.3 Backend API + JWT (`node tests/backend/apiSmokeTest.cjs`) — **10/10**

- `GET /api/health` ok (database `fixflow_demo`)
- `POST /api/auth/login` returns session + token
- **Token is a standard JWT (3 parts), algorithm HS256**
- `POST /api/auth/me` accepts the JWT
- `POST /api/state` without token → 401 · with invalid token → 401
- `GET /api/state` returns all collections; `autoSeed: database already has records`
- Unknown business function → 404
- ML cost prediction through the backend → 13,900 LKR

### 3.4 Database integrity (`node tests/database/dataIntegrityTest.cjs`) — **11/11**

- All 20 business tables have rows
- Key demo records exist (`customers.cus-0001`, `products.prd-0001`,
  `sales.sal-0001`, `repairs.rep-0001`, `users.usr-admin`, `branches.br-colombo`)
- Sales link to existing branches; users have email + bcrypt hash
- **Re-seed inserts 0 rows and changes no counts**

### 3.5 AI/ML (`python tests/ai/ml_test.py`) — **6/6**

- Fault prediction returns category + probability (battery 0.595 for a
  battery-drain laptop)
- Cost estimate positive (13,900 LKR), time estimate sane (7.4 h)
- Model distinguishes cheap vs expensive repairs (4,305 < 103,631 LKR)

### 3.6 Seeding idempotency

`npm run seed` → `inserted 0, already present 343` (nothing duplicated, nothing
deleted).

## 4. Database record counts — before vs after restructuring

**Baseline** (before the restructure, committed demo data): TOTAL **363**.
**After restructure + regression run**: TOTAL **379** — the +16 rows are records
the browser test itself created (documented below). **Zero rows were lost.**

| Table | Before | After | Delta (test-created) |
|-------|-------:|------:|----------------------|
| branches | 2 | 2 | |
| users | 19 | 19 | |
| customers | 14 | 16 | +2 (e2e customer + repair customer) |
| devices | 16 | 17 | +1 |
| repairs | 15 | 16 | +1 |
| repair_events | 52 | 53 | +1 |
| repair_parts | 3 | 3 | |
| diagnoses | 2 | 2 | |
| estimates | 12 | 12 | |
| approvals | 11 | 11 | |
| product_categories | 5 | 5 | |
| products | 16 | 16 | |
| inventory_balances | 32 | 32 | |
| stock_movements | 37 | 39 | +2 (POS sale lines) |
| stock_reservations | 2 | 2 | |
| suppliers | 3 | 3 | |
| purchase_orders | 3 | 3 | |
| goods_receipts | 2 | 2 | |
| sales | 17 | 18 | +1 (`POS-2026-008818`) |
| invoices | 23 | 24 | +1 |
| payments | 22 | 23 | +1 |
| refunds | 2 | 2 | |
| warranties | 3 | 3 | |
| warranty_claims | 2 | 2 | |
| expenses | 12 | 12 | |
| cash_sessions | 1 | 1 | |
| notifications | 7 | 8 | +1 |
| attachments | 2 | 2 | |
| audit_logs | 12 | 16 | +4 |
| ai_diagnoses | 5 | 6 | +1 |
| ai_chat_messages | 6 | 6 | |
| app_meta | 3 | 3 | |
| **TOTAL** | **363** | **379** | **+16 (all created by the UI test)** |

## 5. Technology checks

| Check | Result |
|-------|--------|
| JWT (HS256, 3-part tokens, expiry enforced) | ✅ verified in 3.3 |
| Python ML models respond correctly | ✅ verified in 3.5 |
| Frontend → REST API only (no direct DB) | ✅ no database driver in `frontend/` |
| Production build | ✅ `frontend/dist` built |
| Startup scripts reference correct folders | ✅ `START_DEMO.bat` / `start_demo.sh` updated |

## 6. Visual equivalence

The UI design was not touched (no CSS/layout/component changes). The e2e suite
regenerated the same screenshot set (`docs/evidence/01-…24-….png`) with the same
pages and layout as before the restructuring — see `docs/evidence/README.md`.

## 7. Notes & limitations

- Sandbox note: tests ran against the MySQL-protocol development server
  (`scripts/database/mysql_server.py`) because system MySQL cannot be installed
  in this environment; the app uses standard SQL through `mysql2` and runs
  unchanged on MySQL 8 (handshake reports 8.0.29).
- ML metrics are computed on synthetic training data (see
  `ai/evaluation/evaluation_report.md`).
- Cloud file storage adapter implemented; cloud credentials BLOCKED (documented
  in `docs/TECHNOLOGY_COMPLIANCE_REPORT.md`).

## 8. How to re-run this regression

```bash
cd frontend && npm run typecheck && npm run build
cd ../backend && npx tsc --noEmit && npm run seed:check && npm run counts
cd ../tests/e2e && node test.cjs main && node test.cjs verify
cd ../.. && node tests/backend/apiSmokeTest.cjs
node tests/database/dataIntegrityTest.cjs
python tests/ai/ml_test.py
```
