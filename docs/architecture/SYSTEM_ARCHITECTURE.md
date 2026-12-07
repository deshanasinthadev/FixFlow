# System Architecture

FixFlow follows the **Three-Layer Architecture** required by the academic
proposal.

```
┌─────────────────────────────────────────────────────────────┐
│  PRESENTATION LAYER — React.js (frontend/)                  │
│  Pages, components, forms, charts. The user sees and clicks │
└──────────────────────────┬──────────────────────────────────┘
                           │  REST API (JSON over HTTP, JWT)
┌──────────────────────────▼──────────────────────────────────┐
│  BUSINESS LOGIC LAYER — Node.js (backend/)                  │
│  REST routes · JWT auth · business workflows · validation   │
│  AI proxy ──────────► Python AI service (ai/)               │
└──────────────────────────┬──────────────────────────────────┘
                           │  SQL (mysql2 driver)
┌──────────────────────────▼──────────────────────────────────┐
│  DATA LAYER — MySQL (database/)                             │
│  31 tables · schema.sql · demo data · persistent storage    │
└─────────────────────────────────────────────────────────────┘
```

**Key rule:** the frontend never communicates with MySQL directly. Every read and
write goes through the Node.js REST API. (Verified: no database driver exists in
`frontend/` — its only network dependency is `fetch()` to `/api/*`.)

## Layer 1 — Presentation (frontend/)

- **React 19 + TypeScript**, one file per screen in `frontend/src/pages/`.
- Reusable UI in `frontend/src/components/` (buttons, tables, modals, charts).
- Layout (sidebar/header) in `frontend/src/layouts/AppShell.tsx`.
- Global state in `frontend/src/app/store.tsx`: the UI keeps one `Database`
  object in memory (typed in `frontend/src/domain/types.ts`), loads it from
  `GET /api/state`, and saves changes through `POST /api/state`.
- Permission-driven navigation (`frontend/src/app/navigation.ts` +
  `frontend/src/domain/permissions.ts`) shows each role only its pages.

## Layer 2 — Business Logic (backend/ + ai/)

- **Express REST API** on port 5174 (`backend/src/server.ts`):
  - `routes/systemRoutes.ts` — health, statistics, file upload
  - `routes/authRoutes.ts` — login, current session
  - `routes/stateRoutes.ts` — state load/save, demo seeding
  - `routes/businessRoutes.ts` — named business functions (`/api/fn/:name`)
  - `routes/aiRoutes.ts` — AI diagnosis, chat, ML predictions
- **Authentication** (`backend/src/authentication/authService.ts`): JWT (HS256,
  7-day expiry), bcrypt password verification, role/branch session data.
- **Business rules**:
  - Repair workflows, technician allocation, POS sale construction: pure
    functions in `frontend/src/services/` + `frontend/src/domain/` (shared
    modules invoked by the UI, then persisted through the API — documented
    honestly in the compliance report).
  - State persistence + diff-sync: `backend/src/database/stateSyncService.ts`.
  - Demo data construction: `backend/src/database/demoDataService.ts`.
- **AI integration** (`backend/src/services/aiService.ts`): the backend proxies
  diagnosis/chat/ML-prediction calls to the Python service and persists history.

## Layer 3 — Data (MySQL)

- Database **`fixflow_demo`**, 31 tables (one table per app collection + `app_meta`).
- Connection pool: `backend/src/database/connection.ts` (mysql2).
- Schema: `backend/src/database/schema.ts` / `database/schema/schema.sql`.
- Migration: `CREATE TABLE IF NOT EXISTS` only — additive, never destructive.
- Demo data: `database/demo-data/seedDemoData.ts`, inserted idempotently by
  `backend/src/database/demoDataService.ts` (deterministic IDs; re-run inserts 0).
- Full state document ↔ rows: `backend/src/database/stateSyncService.ts`
  (each record keeps its JSON document in the `data` column + indexed columns).

## Python AI service (ai/)

Runs beside the backend on port 8090 (FastAPI):

- **Rule engine** (in `ai/app.py`): complaint → likely causes, inspection steps,
  safety warnings, suggested parts.
- **ML models** (scikit-learn Random Forests):
  - fault classification (`ai/fault_prediction.py`)
  - cost estimation LKR (`ai/cost_prediction.py`)
  - time estimation hours (`ai/time_prediction.py`)
- Training pipeline in `ai/training/`, metrics in `ai/evaluation/`.
- Full walkthrough: [AI_IMPLEMENTATION_GUIDE.md](./AI_IMPLEMENTATION_GUIDE.md).

## Cross-cutting concerns

| Concern | Where |
|---------|-------|
| Authentication (JWT) | `backend/src/authentication/authService.ts` |
| Authorization (roles/branches) | `frontend/src/domain/permissions.ts` + session role in the backend |
| Input validation | per-route checks in `backend/src/routes/*.ts` + form validation in `frontend/src/pages/*` |
| Audit trail | `audit_logs` table, written by `frontend/src/services/repairService.ts` `audit()` and the sale workflow |
| File storage | `backend/src/services/fileStorageService.ts` (cloud adapter) |

## Deployment view (demo)

```
Browser ──► Vite dev server :8443 ──proxy──► Express API :5174 ──► MySQL :3306
                     │                            │
                     └──proxy /ai──► FastAPI :8090 ◄──┘ (via services/aiService)
```

Startup orchestration: `START_DEMO.bat` / `start_demo.sh`
(see [STARTUP_GUIDE.md](./STARTUP_GUIDE.md)).
Step-by-step flows: [../diagrams/SYSTEM_FLOWS.md](../diagrams/SYSTEM_FLOWS.md).
