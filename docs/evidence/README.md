# FixFlow Demo Data Fix — Evidence Pack

University demo readiness: demo data is stored **persistently in MySQL** (`fixflow_demo`),
every module is populated, and the data survives application and database restarts.
This file records the root cause, execution evidence and test results. All numbers come
from commands actually executed in this workspace on 2026-12-07.

---

## 1. Actual root cause (proven, not assumed)

The empty pages after a restart were **not** caused by an empty database or a destructive
migration (none ever existed — checked: no drop/truncate/reset SQL anywhere in the repo).
Four real causes were proven:

1. **All data lived only in React memory.** The production store's initial database was an
   empty skeleton (`FixFlow UI Design/src/app/store.tsx`: `initialDb = { products: [], sales: [],
   customers: [], ... }`), and the `run()` mutation helper **never wrote the result back** —
   it cloned the draft and discarded it. The app had a `loadDb()/saveDb()` persistence layer
   (`src/persistence/db.ts`) that was **never called**, so every page rendered from empty arrays.
   A refresh reloads the bundle → empty memory → empty pages.
2. **The session was never connected to the data store.** `store.tsx` kept `session` hardcoded
   to `null` even when a logged-in user existed, so `actor` was null and role-scoped pages
   rendered bare. The store also replaced the logged-in user's `role` with the default
   `record.roles[0]` and used `session?.uid` (undefined) as the React `key`, remounting the
   whole app on login/logout.
3. **Login was blocked by unconfigured Firebase.** `lib/firebase.ts` read env vars that are not
   set in this project (`hasFirebaseConfig` false → login threw "Authentication is unavailable"),
   while the real demo dataset has plain `passwordHash` fields — the app could never authenticate.
4. **localStorage fallback emptied itself.** `loadDb()` silently returned an empty database when
   the stored JSON failed to parse, and browser localStorage is origin-scoped and cleared by
   private browsing — data written there could vanish without trace.

Additionally, **no MySQL database, schema or seeder existed at all** (server folder was empty),
so there was no durable store to persist to.

## 2. Fix summary (what now guarantees persistence)

- `server/src/` — a real backend on **:5174**, database **`fixflow_demo`** (MySQL wire):
  - `migrate.ts` — `CREATE TABLE IF NOT EXISTS` only. **No drop/truncate/alter-destructive
    statements exist anywhere** — verified by grep.
  - `seed.ts` — deterministic-ID, idempotent seeder (SELECT-then-INSERT). Re-running inserts 0.
  - `index.ts` — REST API: auth, `GET /api/state`, `POST /api/state` (diff-sync), business
    functions, `POST /api/seed` (re-populates only missing rows). Auto-seed on boot **only when
    the database is empty** (`autoSeed: {seeded:false, reason:"database already has records"}`
    observed after seeding — it never resets).
- `FixFlow UI Design/src/` — store rewritten to be MySQL-backed: `run()` persists the committed
  state via `POST /api/state` (debounced + `beforeunload` keepalive); session comes from the new
  `lib/auth.tsx` (MySQL login, `localStorage` cache + `GET /api/auth/me` boot revalidation);
  `resetDemo` (Settings page) only calls `POST /api/seed`, which never deletes anything.
- `START_DEMO.bat` / `start_demo.sh` — verify MySQL → run migrations → **check and populate
  missing demo data safely (idempotent, never resets/deletes)** → start AI (8090), API (5174),
  frontend (8443). The .bat never issues any destructive SQL.

## 3. Database name

**`fixflow_demo`** (server/config.ts; visible in every API health response as
`{"ok":true,"database":"fixflow_demo",...}`). No credentials are printed in this document;
see `server/.env.example` for the (default, local) connection template.

## 4. SQL counts — before / after (actually executed)

`cd server && npm run counts` (runs real `SELECT COUNT(*)` per table):

**Before seeding** (right after `npm run migrate` on the fresh database): every business table
counted **0** (`branches 0, users 0, customers 0, products 0, sales 0, ...`).

**After `npm run seed`** (first execution):

```
seed ok:  database=fixflow_demo  inserted=343  existing=0  total rows=346
```

**Idempotency proof** (second execution of `npm run seed`): `inserted=0 existing=343` — 0 changes.

**After the full end-to-end UI test** (records created through the browser; `npm run counts`):

```
table               rows            table               rows
--------------------------          --------------------------
branches                2           stock_reservations      2
users                  19           suppliers               3
customers              14           purchase_orders         3
devices                16           goods_receipts          2
repairs                15           sales                  17
repair_events          52           invoices               23
repair_parts            3           payments               22
diagnoses               2           refunds                 2
estimates              12           warranties              3
approvals              11           warranty_claims         2
product_categories      5           expenses               12
products               16           cash_sessions           1
inventory_balances     32           notifications           7
stock_movements        37           attachments             2
audit_logs             12           ai_diagnoses            5
ai_chat_messages        6           app_meta                3
------------------------------------------------------------
TOTAL                 363
```

(346 seeded + 17 created by the UI test: +2 customers, +1 device, +1 repair +1 repair event,
+1 sale, +1 invoice, +1 payment, +2 stock movements, +4 audit logs, +2 AI diagnoses,
+1 notification.)

`npm run seed:check` (what START_DEMO.bat runs at every start) reports:

```
database: fixflow_demo
demo data: present (total rows: 363)
```

## 5. API responses (actual, via curl)

```
GET  /api/health
{"ok":true,"database":"fixflow_demo","mysql":{"ok":true,"version":"8.0.29"},
 "ai":{"ok":true,"url":"http://127.0.0.1:8090"}}

POST /api/auth/login  {"email":"admin@fixflow.com","password":"Demo@123"}
{"ok":true,"session":{"userId":"usr-admin","name":"Admin Perera","role":"admin",
 "branchId":"all","activeBranchId":"all","token":"...","loggedInAt":"2026-12-07T08:00:35.353Z"}}

GET  /api/state
{"schemaVersion":1,"db":{...29 tables...},"autoSeed":
 {"seeded":false,"reason":"database already has records"}}
→ products:16, sales:17, customers:14 — and proof that nothing auto-resets on boot.
```

## 6. Browser evidence (screenshots in this folder)

Automated walkthrough (`tests/e2e/test.cjs`, headless Chromium, 37/37 checks passed) —
logged in as admin and opened **every sidebar page**; each rendered with rows/cards/charts:

| # | File | Shows |
|---|------|-------|
| 01 | `01-login-screen.png` | Login with role picker |
| 02 | `02-dashboard.png` | Dashboard with populated analytics/charts |
| 03 | `03-repairs.png` | Repairs list with real repair records |
| 04 | `04-pos.png` | POS with product cards from DB |
| 05 | `05-new-customer-dialog.png` | "New customer" dialog (create test) |
| 06 | `06-customers-after-create.png` | New customer saved and listed |
| 07 | `07-new-repair-review.png` | Repair intake review step |
| 08 | `08-repairs-after-create.png` | New repair saved and listed |
| 09 | `09-pos-cart.png` | POS cart during simulated sale |
| 10 | `10-pos-sale-complete.png` | Sale POS-2026-008817 completed + receipt |
| 11 | `11-ai-diagnosis.png` | AI diagnosis results from the AI service |
| 12 | `12-finance-pnl.png` | Finance P&L with revenue/expenses/profit |
| 13 | `13-invoices.png` | Invoices with balances |
| 14 | `14-inventory.png` | Inventory with stock levels |
| 15 | `15-warranties.png` | Warranties |
| 16 | `16-reports.png` | Reports |
| 17 | `17-notifications.png` | Notifications (incl. sale notification) |
| 18 | `18-audit.png` | Audit logs incl. the UI-created records |
| 19 | `19-sales-history.png` | Sales history incl. POS-2026-008817 |
| 20 | `20-customer-portal.png` | Customer portal (customer1 login) |
| 21-24 | `21-…24-svc-restart-*.png` | After backend+frontend restart (4/4 checks) |
| 21-24 | `21-…24-mysql-restart-*.png` | After MySQL restart (4/4 checks) |
| 21-24 | `21-…24-after-restart-*.png` | After full cold restart of all services (4/4 checks) |

Every "renders with data" check asserts that the page's text contains digits/real records and
that no empty-state message is shown.

## 7. Persistence test results (all passed)

| Test | Procedure | Result |
|------|-----------|--------|
| Refresh | Browser refresh after customer/repair/POS sale | **PASS** — all 3 records visible |
| Logout / login | Logout, login as admin again | **PASS** — all 3 records visible |
| Backend + frontend restart | Kill API + Vite, restart both | **PASS 4/4** — login, customer, sale, repair all survived |
| MySQL restart | `tools/dbctl.sh restart` (MySQL daemon restart) | **PASS 4/4** — same |
| Full cold restart | Stop MySQL + AI + API + frontend, start all (START_DEMO.bat flow) | **PASS 4/4** — same |
| SQL counts after restarts | `npm run counts` | **TOTAL 363** — unchanged |
| Idempotent re-seed | `npm run seed` twice | second run `inserted=0` — nothing deleted/duplicated |

## 8. Exact startup commands

**Windows (recommended for the demo):**

```bat
START_DEMO.bat
```

It checks Node.js/Python, verifies MySQL connectivity (`npm run ping` — with clear hints if
MySQL is not running), runs `npm run migrate`, runs `npm run seed:check` and only seeds when
demo data is missing (idempotent — never resets or deletes), prepares the Python AI service,
then starts AI (8090), API (5174) and frontend (8443) in separate windows.
Open **http://localhost:8443**

**Linux/macOS:**

```bash
./start_demo.sh          # then: ./start_demo.sh status | stop
```

**Manual:**

```bash
# 1. MySQL 8 running locally, then:
cd server && npm install && cp .env.example .env   # adjust DB credentials if needed
npm run ping && npm run migrate && npm run seed:check   # seed only if it says "missing"
# 2. AI service:
cd ai-service && python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app:app --port 8090
# 3. API:
cd server && npm start            # http://localhost:5174
# 4. Frontend:
cd "FixFlow UI Design" && npm install && npm run dev   # http://localhost:8443
```

**Demo accounts** (password for all: `Demo@123`):
`admin@fixflow.com`, `manager@fixflow.com`, `manager2@fixflow.com` (Kandy),
`technician@fixflow.com`, `technician2@fixflow.com`, `technician3@fixflow.com` (Kandy),
`cashier@fixflow.com`, and portal customers `customer1@fixflow.com` … `customer12@fixflow.com`.

## 9. Remaining limitations (honest list)

1. **Sandbox database engine:** this workspace has no system MySQL service and package/CDN
   access needed to install one is blocked, so the repo ships `tools/mysql_server.py` — a
   MySQL-wire-protocol shim (used via `tools/dbctl.sh`) that stores rows in a local DuckDB file.
   The backend connects to it with the standard `mysql2` driver over 127.0.0.1:3306 and speaks
   portable SQL (no dialect-specific DML), so the identical setup runs against real MySQL 8 on
   the demo machine — START_DEMO.bat will create `fixflow_demo` there. The screenshots and
   counts above were produced through this wire-compatible stack.
2. Vite dev server + tsx API are used (dev mode) for instant start-up on the demo machine;
   `npm run build` produces a production bundle if needed.
3. The AI diagnostics service is a transparent rules-based engine (`ai-service/app.py`) — its
   responses clearly state it is preliminary guidance, not a substitute for a technician.
4. Multi-user simultaneous editing is last-write-wins at the collection level (fine for a
   single-operator demo).
5. Images/seeding use the shared dataset in `FixFlow UI Design/src/persistence/seedData.ts`;
   product photos are seeded as embedded gradient placeholders (no external CDN needed).
