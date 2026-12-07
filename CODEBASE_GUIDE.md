# Codebase Guide — Feature → Code Map

Every major feature of FixFlow with the exact files that implement it.
All paths are relative to the repository root and verified against the real code.

Legend: **FE** = frontend file · **API** = REST endpoint · **BE** = backend file ·
**DB** = MySQL table · **PY** = Python file · **FN** = important function.

---

## 1. Login & Authentication (JWT)

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/LoginPage.tsx` |
| FE | `frontend/src/lib/auth.tsx` (session provider, token storage) |
| API | `POST /api/auth/login`, `POST /api/auth/me` |
| BE | `backend/src/routes/authRoutes.ts` |
| BE | `backend/src/authentication/authService.ts` |
| DB | `users` (email, password_hash, role, branch) |

**FN:** `login(email, password)` verifies the bcrypt hash and creates a JWT
(`jwt.sign`, HS256, 7-day expiry). `verifyToken()` checks signature + expiry on
every protected request. `requireAuth` rejects requests without a valid token.

**How it works:** the login form posts credentials → the backend verifies the
bcrypt password hash in the `users` table → returns a signed JWT → the frontend
stores it and sends `Authorization: Bearer <token>` with every API call.

## 2. Role & Branch Permissions

| Part | Location |
|------|----------|
| FE | `frontend/src/domain/permissions.ts` (`permissionsForRole`, `scopeFor`, `inBranchScope`) |
| FE | `frontend/src/app/navigation.ts` (menu items per permission) |
| BE | session `role`/`branchId` from the JWT-backed session |

**How it works:** each role (admin, manager, technician, cashier, customer) maps to
a permission set; the sidebar shows only permitted pages; record lists are scoped
to the user's branch (or their own customer/technician record).

## 3. Dashboard

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/DashboardPage.tsx` |
| FE | `frontend/src/components/charts.tsx` |
| FE | `frontend/src/domain/calculations.ts` |
| DB | reads from `sales`, `repairs`, `invoices`, `expenses`, `inventory_balances` |

**FN:** `dailyBuckets()`, `salesRevenueCents()`, `repairRevenueCents()`, `grossProfitCents()`.
**How it works:** the dashboard computes metrics in the browser from the state that
was loaded from MySQL through `GET /api/state`.

## 4. Repair Request Creation (intake)

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/RepairIntakePage.tsx` |
| FE | `frontend/src/services/repairService.ts` |
| API | `POST /api/state` (persists the new repair) |
| BE | `backend/src/database/stateSyncService.ts` (`syncState`) |
| DB | `repairs`, `repair_events`, `devices`, `customers` |

**FN:** `createRepair(db, input, actor)` — validates the customer/device, creates
(or finds) the customer + device records, opens the repair job, writes an audit
entry and a notification, all in one state transaction that syncs to MySQL.

## 5. Repair Workflow (stages, board, detail)

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/RepairsPage.tsx`, `RepairBoardPage.tsx`, `RepairDetailPage.tsx` |
| FE | `frontend/src/pages/repairHelpers.ts` (`useScopedRepairs`) |
| FE | `frontend/src/domain/workflows.ts` (repair stages) |
| DB | `repairs`, `repair_events`, `repair_parts`, `estimates`, `approvals` |

**How it works:** a repair moves through stages (intake → inspection → waiting
approval → in progress → ready → delivered). The board groups jobs by stage; the
detail page manages events, parts, estimates and invoices for one job.

## 6. Smart Technician Allocation

| Part | Location |
|------|----------|
| FE | `frontend/src/services/repairService.ts` → `repairTechnicianSuggestions()` |
| DB | `users` (role technician: skills, specialization, branch), `repairs` (workload) |

**How it works (simple explanation):** the function looks at all active technicians
and scores each one on: matching **skills/specialization** to the device type and
fault category, **branch** match, **availability** (active account), current
**workload** (open repair jobs assigned), and estimated duration headroom. The
suggestions are shown ranked in the repair intake/detail screens; the manager
makes the final assignment. The scoring factors are exactly the ones in
`repairTechnicianSuggestions` — nothing more is claimed.

## 7. AI Diagnosis (rules + ML)

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/AIDiagnosisPage.tsx` |
| API | `POST /api/fn/runAiDiagnosis` → `POST /api/ai/diagnose` |
| BE | `backend/src/routes/businessRoutes.ts`, `backend/src/services/aiService.ts` |
| PY | `ai/app.py` (`/diagnose`), `ai/fault_prediction.py`, `ai/cost_prediction.py`, `ai/time_prediction.py` |
| DB | `ai_diagnoses`, `diagnoses` |

**FN:** `analyse()` (rules), `predict_fault()`, `predict_cost()`, `predict_time()` (ML).
**How it works:** the complaint text is matched against the rule table (likely
causes, inspection steps, safety warnings, suggested parts) AND the ML models
predict the fault category, repair cost (LKR) and repair time (hours). The result
is shown to the technician and can be attached to the repair.

## 8. AI Cost Prediction

| Part | Location |
|------|----------|
| PY | `ai/cost_prediction.py` (`predict_cost`), trained by `ai/training/train_cost_model.py` |
| API | `POST /api/ai/predict/cost` |
| DB model | `ai/models/cost_model.joblib` (Random Forest Regressor) |

**Input:** device type, fault category, brand tier, device age, parts quality.
**Output:** `estimated_cost_lkr` (e.g. laptop battery repair → 13,900 LKR).

## 9. AI Time Prediction

| Part | Location |
|------|----------|
| PY | `ai/time_prediction.py` (`predict_time`), trained by `ai/training/train_time_model.py` |
| API | `POST /api/ai/predict/time` |
| DB model | `ai/models/time_model.joblib` (Random Forest Regressor) |

**Input:** device type, fault category, open-job workload, technician skill.
**Output:** `estimated_hours` (e.g. laptop motherboard, 4 open jobs → 7.4 hours).

## 10. AI Assistant (chatbot)

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/AIAssistantPage.tsx` |
| API | `POST /api/fn/runAiChat`, `GET/POST /api/ai/chat-history` |
| PY | `ai/app.py` (`/chat`) |
| DB | `ai_chat_messages` (per-user history) |

**How it works:** the chat reply is generated by the Node.js backend orchestrating
the Python service (greetings, pricing/warranty questions, or a quick rule-based
diagnosis summary). Each message is saved to MySQL so history survives restarts.

## 11. POS Checkout

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/POSPage.tsx` |
| FE | `frontend/src/services/salesService.ts` → `completeSale()` |
| API | `POST /api/state` |
| DB | `sales`, `invoices`, `payments`, `stock_movements`, `inventory_balances` |

**FN:** `completeSale(db, {branchId, customerId?, lines, method}, actor)`.
**How it works:** products are picked into a cart; on "Complete sale" one state
transaction creates the sale + invoice + payment, decrements stock (stock
movements), writes the audit log and raises a notification — then syncs to MySQL.

## 12. Inventory & Stock Movements

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/InventoryPage.tsx`, `MovementsPage.tsx` |
| FE | `frontend/src/domain/calculations.ts` (`onHandFor`, `lowStockProducts`, `stockValueCents`) |
| DB | `products`, `inventory_balances`, `stock_movements`, `stock_reservations` |

## 13. Purchasing (Suppliers + Purchase Orders)

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/SuppliersPage.tsx`, `PurchaseOrdersPage.tsx` |
| DB | `suppliers`, `purchase_orders`, `goods_receipts` |

## 14. Customers & Devices

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/CustomersPage.tsx` (create-customer form), `DevicesPage.tsx` |
| FE | `frontend/src/services/salesService.ts` → `createCustomer()` |
| DB | `customers`, `devices` |

## 15. Invoices, Payments, Returns & Refunds

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/InvoicesPage.tsx`, `PaymentsPage.tsx`, `ReturnsPage.tsx` |
| FE | `frontend/src/services/salesService.ts` → `requestRefund()` |
| FE | `frontend/src/domain/calculations.ts` (`invoiceBalance`, `receivablesCents`) |
| DB | `invoices`, `payments`, `refunds` |

## 16. Finance (Profit & Loss) and Expenses

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/FinancePage.tsx`, `ExpensesPage.tsx` |
| FE | `frontend/src/domain/calculations.ts` (`grossProfitCents`, `costOfGoodsCents`, `expenseTotalCents`) |
| DB | `sales`, `invoices`, `expenses` |

## 17. Warranties & Claims

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/WarrantiesPage.tsx`, `ClaimsPage.tsx` |
| DB | `warranties`, `warranty_claims` |

## 18. Reports & Analytics

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/ReportsPage.tsx` |
| FE | `frontend/src/domain/calculations.ts` (`salesInRange`, `rangeFor`, `dailyBuckets`) |

## 19. Notifications

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/NotificationsPage.tsx`, `frontend/src/layouts/AppShell.tsx` (bell) |
| DB | `notifications` |

## 20. Customer Portal

| Part | Location |
|------|----------|
| FE | `frontend/src/pages/PortalPage.tsx` |
| FE | `frontend/src/domain/permissions.ts` (`portal.access`, `portal.approve_estimate`) |
| DB | `repairs`, `estimates`, `invoices`, `warranties` (scoped to the customer) |

## 21. Branches, Staff, Audit Logs, Settings

| Feature | FE | DB |
|---------|----|----|
| Branches | `frontend/src/pages/BranchesPage.tsx` | `branches` |
| Staff & Permissions | `frontend/src/pages/StaffPage.tsx` | `users` |
| Audit Logs | `frontend/src/pages/AuditPage.tsx` | `audit_logs` |
| Settings | `frontend/src/pages/SettingsPage.tsx` | `app_meta`, `business` settings |

## 22. File Storage (cloud adapter)

| Part | Location |
|------|----------|
| API | `POST /api/files`, `GET /api/files/:name` |
| BE | `backend/src/services/fileStorageService.ts` |
| DB | `attachments` (file metadata) |

**How it works:** `saveUpload()` writes through the configured provider —
S3-compatible cloud storage when `CLOUD_STORAGE_*` env vars are set, otherwise the
local-disk fallback (clearly labeled as local, not cloud).

## 23. State Synchronization (how every page persists)

| Part | Location |
|------|----------|
| FE | `frontend/src/app/store.tsx` (`run()` → debounced save) |
| API | `GET /api/state`, `POST /api/state` |
| BE | `backend/src/routes/stateRoutes.ts`, `backend/src/database/stateSyncService.ts` |

**How it works:** the UI keeps one in-memory state object (the `Database` type).
Every change runs through `run(fn)` and is saved to MySQL via `POST /api/state`,
which diffs the changed collections and upserts rows (SELECT then INSERT/UPDATE).

## 24. Demo Data & Seeding

| Part | Location |
|------|----------|
| Data | `database/demo-data/seedDemoData.ts` (`createSeedDatabase`, `DEMO_ACCOUNTS`) |
| Seeder | `backend/src/database/demoDataService.ts` (`seedDemoData`) |
| CLI | `backend/src/cli.ts` (`npm run seed`, `seed:check`) |
| SQL | `database/demo-data/seed_demo_data.sql` (generated snapshot) |
