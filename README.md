# FixFlow

Repair-shop management for a small chain — repairs, inventory, POS, billing, purchasing,
warranties and a customer portal in one role-aware workspace.

This repository now runs as a **full-stack demo**:

| Layer | Tech | Port |
|-------|------|------|
| Frontend | React 19 · TypeScript · Vite 8 · Tailwind CSS v4 (`FixFlow UI Design/`) | **8443** |
| Backend API | Node.js · Express · TypeScript (`server/`) | **5174** |
| AI diagnostics | Python · FastAPI rule engine (`ai-service/`) | **8090** |
| Database | MySQL 8, database **`fixflow_demo`** (31 tables) | 3306 |

All demo data is stored **persistently in MySQL** through an idempotent seeder — the app never
resets or deletes business records, and there is no in-memory or hardcoded-frontend data store.

## Quick start (for the demo)

**Windows**

```bat
START_DEMO.bat
```

**Linux/macOS**

```bash
./start_demo.sh
```

Then open **http://localhost:8443**. The script verifies MySQL connectivity, runs migrations,
safely populates missing demo data (idempotent — never resets anything) and starts all three
services. Details, manual start-up commands and demo accounts: [`docs/evidence/README.md`](./docs/evidence/README.md).

**Demo accounts** — password for all: `Demo@123`

- `admin@fixflow.com` (admin, all branches)
- `manager@fixflow.com` (manager, Colombo) · `manager2@fixflow.com` (manager, Kandy)
- `technician@fixflow.com` / `technician2@fixflow.com` (Colombo) · `technician3@fixflow.com` (Kandy)
- `cashier@fixflow.com` (cashier, Colombo)
- `customer1@fixflow.com` … `customer12@fixflow.com` (customer portal)

## Repository layout

```
FixFlow UI Design/   Frontend (React 19 + Vite 8 + Tailwind 4) — role-aware UI, all modules
server/              Backend (Express + mysql2): schema, idempotent seeder, REST API on :5174
ai-service/          Python FastAPI diagnostics rule engine on :8090
tools/               Dev utilities: dbctl (local MySQL-wire DB for sandboxed runs), e2e tests
docs/evidence/       Demo-data fix evidence pack: root cause, SQL counts, screenshots
START_DEMO.bat       Windows one-click startup (verify → migrate → seed if missing → run)
start_demo.sh        Linux/macOS twin
```

## Frontend scripts

| Script | What it does |
| ------------------- | ----------------------------------------------- |
| `npm run dev` | Vite dev server with HMR (`PORT` overrides 8443) |
| `npm run typecheck` | `tsc --noEmit` — type errors fail the build |
| `npm run build` | typecheck, then production build to `dist/` |
| `npm run preview` | Serve the production build |

Backend scripts (`cd server`): `npm run ping` (DB connectivity), `npm run migrate`,
`npm run seed` (idempotent), `npm run seed:check`, `npm run counts` (SQL row counts),
`npm start` (API on 5174).

## Demo data & persistence guarantees

- Seed data lives in `FixFlow UI Design/src/persistence/seedData.ts` and is written to MySQL by
  `server/src/seed.ts` with deterministic IDs — re-running the seeder inserts nothing and never
  deletes anything (proven: second run reports `inserted=0`).
- `npm run migrate` only creates missing tables (`CREATE TABLE IF NOT EXISTS`) — there are no
  destructive migrations.
- Runtime changes (new customers, repairs, POS sales…) sync to MySQL through the API and survive
  restarts of the frontend, backend and database (see `docs/evidence/README.md` for the test log).

## Where this started

The first commit is the original design-prototype UI with mock data held in React state. The
current code connects that UI to the MySQL backend, adds the missing data-entry modules
(POS checkout, sales history, purchasing, customers, devices, finance, expenses, invoices,
payments, returns/refunds, warranties, claims, reports, notifications, branches, staff, audit
logs, settings) and wires role-based login.
