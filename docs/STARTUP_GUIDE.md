# Startup Guide

How to run FixFlow for development (hot reload, three services) or how the
production build runs.

> **Installing on a shop PC?** Use [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) —
> `Setup FixFlow.bat` then `FixFlow.bat`, one port (8080), no MySQL installation
> needed. This page describes the developer setup (Vite on 8443).

## Requirements

| Tool | Version | Check |
|------|---------|-------|
| Node.js | 18 or newer | `node -v` |
| npm | comes with Node | `npm -v` |
| Python | 3.11 or newer | `python --version` |
| MySQL | 8.x | `mysql --version` (service must be running) — or use the bundled engine below |

## Option A — one click (recommended for the demo)

**Windows:**

```bat
START_DEMO.bat
```

**Linux / macOS:**

```bash
./start_demo.sh          # status: ./start_demo.sh status   |   stop: ./start_demo.sh stop
```

The script:
1. checks Node.js and Python are installed
2. creates `backend/.env` from `backend/.env.example` if missing
3. installs npm/pip dependencies if missing
4. **verifies MySQL connectivity** (`npm run ping`) — with clear error hints if MySQL is down
5. runs database migrations (`npm run migrate` — creates missing tables only)
6. checks demo data (`npm run seed:check`) and seeds **only if missing** (idempotent;
   it never resets or deletes anything)
7. starts the three services in separate windows/ports

Then open **http://localhost:8443**.

## Option B — manual (step by step)

```bash
# 1. Database: make sure MySQL 8 is running, then:
cd backend
cp .env.example .env          # adjust DB_USER / DB_PASSWORD if needed
npm install
npm run ping                  # must print: mysql ok (…)
npm run migrate               # creates fixflow_demo + 31 tables (safe to re-run)
npm run seed:check            # prints whether demo data is present
npm run seed                  # only if seed:check says MISSING

# 2. Python AI service (port 8090):
cd ../ai
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt    # Windows
# .venv/bin/pip install -r requirements.txt      # Linux/macOS
.venv\Scripts\python -m uvicorn app:app --host 0.0.0.0 --port 8090   # Windows
# .venv/bin/python -m uvicorn app:app --host 0.0.0.0 --port 8090     # Linux/macOS

# 3. Node.js backend (port 5174):
cd ../backend
npm start

# 4. React frontend (port 8443) — new terminal:
cd ../frontend
npm install
npm run dev
```

## Services and ports

| Service | URL | Started by |
|---------|-----|-----------|
| React frontend | http://localhost:8443 | `frontend` → `npm run dev` |
| Node.js REST API | http://localhost:5174 | `backend` → `npm start` |
| Python AI service | http://localhost:8090 | `ai` → `uvicorn app:app` |
| MySQL | 127.0.0.1:3306 | MySQL service (Windows services / `systemctl`) |

The frontend dev server proxies `/api/*` to the backend and `/ai/*` to the Python
service (see `frontend/vite.config.ts`), so the browser only talks to port 8443.

## Demo accounts

Password for all: **`Demo@123`**

`admin@fixflow.com` (admin) · `manager@fixflow.com`, `manager2@fixflow.com`
(managers) · `technician@fixflow.com`, `technician2@fixflow.com`,
`technician3@fixflow.com` (technicians) · `cashier@fixflow.com` (cashier) ·
`customer1@fixflow.com` … `customer12@fixflow.com` (customer portal).

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `npm run ping` fails | Start MySQL (Windows: Services → MySQL80). Check `DB_HOST/DB_PORT/DB_USER/DB_PASSWORD` in `backend/.env`. |
| Port already in use | Another instance is running. Close it or change `API_PORT`/`PORT`. |
| Pages show "Could not load data" | The backend is not running — start it (`cd backend && npm start`). |
| AI features fail | Start the Python service (port 8090). Check `ai/.venv` installed `requirements.txt`. |
| `seed:check` says MISSING | Run `npm run seed` — it safely adds only missing demo rows. |
| Login rejected | Use the accounts above with `Demo@123`. |

## Data safety (what startup never does)

- never drops, truncates or deletes tables/rows
- never resets demo data (seeding is additive and idempotent)
- migrations are `CREATE TABLE IF NOT EXISTS` only

## No MySQL installed? (sandbox / single-PC development)

`node scripts/fixflow.mjs start` (the production launcher) detects a running MySQL
server automatically and otherwise starts the bundled MySQL-compatible engine.
For development you can also run the database alone:

```bash
scripts/database/dbctl.sh start      # MySQL wire protocol on 3306, data in .data/duckdb
scripts/database/dbctl.sh status
scripts/database/dbctl.sh stop
```

`DB_MODE` in `backend/.env` controls this: `auto` (default), `embedded` or
`external`. See [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md#5-database-modes).

## Production build (what the customer runs)

```bash
cd frontend && npm run build       # typecheck + build → frontend/dist
cd ../backend && npm run build     # bundle the API → backend/dist/*.mjs

node scripts/fixflow.mjs start     # API + web app on :8080, AI on :8090
node scripts/fixflow.mjs status
node scripts/fixflow.mjs stop
```

The API serves `frontend/dist` itself, so there is no Vite process in production.
`node scripts/package-release.mjs` builds the complete hand-over folder and zip.
