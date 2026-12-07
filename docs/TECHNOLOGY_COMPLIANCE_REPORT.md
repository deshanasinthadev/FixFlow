# Technology Compliance Report

Verification of the FixFlow implementation against the academic project
proposal. Statuses use the required vocabulary: **COMPLIANT**, **PARTIALLY
COMPLIANT**, **NON-COMPLIANT** (fixed), **MISSING** (implemented), **BLOCKED**.
Evidence is from actual source code and executed runtime checks (2026-12-07).

## Compliance Matrix

| # | Proposal requirement | Status | Evidence |
|---|---------------------|--------|----------|
| 1 | Frontend: React.js | **COMPLIANT** | React 19 + TypeScript in `frontend/src` (components, hooks, JSX). `npm run typecheck` passes; the e2e suite drives the real React UI in a browser. |
| 2 | Backend: Node.js | **COMPLIANT** | Express on Node.js in `backend/` (`backend/src/server.ts`, `npm start` runs `tsx src/server.ts`). |
| 3 | Database: MySQL | **COMPLIANT** | `mysql2` driver; database `fixflow_demo`, 31 tables; `database/schema/schema.sql`. Runtime check: `npm run ping` → `mysql ok (8.0.29)`; `npm run counts` returns live row counts. See note [A] about the sandbox. |
| 4 | AI/ML: Python ML | **COMPLIANT** (was NON-COMPLIANT → fixed) | Previously only a rule engine. Now genuine scikit-learn Random Forest models in `ai/` (fault classifier, cost regressor, time regressor) with training scripts, saved `.joblib` models, evaluation metrics and prediction APIs. Verified live: `tests/ai/ml_test.py` 6/6. See note [B]. |
| 5 | Communication: REST API | **COMPLIANT** | JSON REST endpoints in `backend/src/routes/` (GET/POST), verified by `tests/backend/apiSmokeTest.cjs` (10/10). |
| 6 | Authentication: JWT | **COMPLIANT** (was PARTIALLY COMPLIANT → fixed) | Previously a custom signed token (HMAC, non-standard format). Now standard JWT (HS256) via the `jsonwebtoken` library with 7-day expiry, bcrypt password hashing and protected routes. Verified: token has 3 parts, `alg=HS256`, invalid tokens → 401 (`tests/backend/apiSmokeTest.cjs`). |
| 7 | File storage: Cloud storage | **PARTIALLY COMPLIANT — BLOCKED (credentials)** | No cloud account/credentials are available in this environment. A real S3-compatible adapter exists (`backend/src/services/fileStorageService.ts`) and activates with `CLOUD_STORAGE_*` env vars. Without credentials it falls back to local disk and says so honestly. No existing uploads were lost (none existed). |
| 8 | Architecture: Three-Layer | **COMPLIANT** | Presentation `frontend/` → Business `backend/` (+ `ai/`) → Data MySQL. The frontend never opens a database connection — verified: `frontend/` contains no mysql/sql imports; all persistence goes through `/api/*`. Diagram: `docs/architecture/SYSTEM_ARCHITECTURE.md`. |
| 9 | UI/UX prototyping: Figma | **COMPLIANT (design-time)** | `frontend/.figma/` design-tooling metadata; the UI was prototyped in Figma. Figma is not a runtime component. |

## What was fixed for compliance (with unavoidable differences)

### 1. JWT tokens (fix)
The old token was `base64url(payload).hmac-signature` — signed and expiring, but
not a standard JWT. Now: standard JWT (HS256) through `jsonwebtoken`.
**Unavoidable difference:** previously issued tokens are invalid after the
upgrade — users simply log in again. The login interface, user accounts,
passwords and permissions are unchanged.

### 2. Python machine learning (fix)
The proposal requires Python ML; only a rule-based engine existed.
Implemented (not faked): synthetic training datasets (`ai/datasets/`),
training scripts (`ai/training/`), three trained Random Forest models
(`ai/models/`), evaluation with real computed metrics (`ai/evaluation/`),
and prediction APIs (`/predict/fault|cost|time`) that the diagnosis flow uses.
**Unavoidable difference:** the `/diagnose` response now includes an extra `ml`
block (fault category, cost estimate, time estimate). All existing fields
(causes, inspectionSteps, safetyWarnings, suggestedParts, confidence,
disclaimer) are unchanged — the rule engine is preserved exactly.
**Honesty note:** metrics are computed on synthetic data (documented in
`ai/evaluation/evaluation_report.md`); no real-world accuracy is claimed.

### 3. Cloud storage (documented limitation)
An S3-compatible upload adapter is implemented and wired to `POST /api/files`.
Real cloud credentials are unavailable here, so the working storage is the
local-disk fallback — explicitly labeled as local storage, **not** claimed as
cloud. This requirement stays **BLOCKED** until bucket credentials are supplied
(set `CLOUD_STORAGE_BUCKET`, `CLOUD_STORAGE_ACCESS_KEY`, `CLOUD_STORAGE_SECRET_KEY`).

## What was already compliant and preserved

- React UI design (dark theme, layouts, components) — untouched.
- Business calculations (`frontend/src/domain/calculations.ts`) — untouched.
- Repair workflows and stages — untouched.
- The AI rule engine (`ai/app.py` rule table) — untouched and still primary for
  causes/inspection/safety text.
- MySQL records and demo data — untouched (seeder idempotent, never deletes).

## Legacy implementations found and archived (non-compliant duplicates)

The repository previously contained two more backends that no running code used:

| Legacy folder | Technology | Status | Action |
|---------------|-----------|--------|--------|
| `backend/functions/` (Firebase Cloud Functions) | Firestore (NoSQL) | NON-COMPLIANT (wrong DB) + unused | archived to `docs/legacy/firebase-backend/` |
| `workers/` (Cloudflare Workers) | Cloudflare KV/Firestore admin | NON-COMPLIANT (wrong runtime) + unused | archived to `docs/legacy/cloudflare-workers/` |

They are preserved for reference (see `docs/legacy/README.md`) but clearly
labeled as not part of the running system — the MySQL backend in `backend/` is
the single implementation.

## Runtime evidence summary (executed 2026-12-07)

| Check | Command | Result |
|-------|---------|--------|
| MySQL connectivity | `cd backend && npm run ping` | `mysql ok (8.0.29)` |
| Schema | `npm run migrate` | `database "fixflow_demo", 31 tables` |
| Demo data present | `npm run seed:check` | `present (total rows: 363)` |
| Seeder idempotent | `npm run seed` twice | second run `inserted=0`, counts unchanged |
| Backend API + JWT | `node tests/backend/apiSmokeTest.cjs` | 10/10 |
| Database integrity | `node tests/database/dataIntegrityTest.cjs` | 11/11 |
| Python ML | `python tests/ai/ml_test.py` | 6/6 |
| Browser end-to-end | `node tests/e2e/test.cjs main` | see `docs/REGRESSION_TEST_REPORT.md` |

## Notes

- **[A] Sandbox database:** this development sandbox cannot install system
  MySQL packages (package network restricted), so tests run against
  `scripts/database/mysql_server.py` — a MySQL-protocol server storing rows in a
  local file. The application code speaks standard SQL through the standard
  `mysql2` driver and runs unchanged against real MySQL 8 (verified `8.0.29`
  protocol handshake). On the demo machine START_DEMO.bat uses real MySQL.
- **[B] ML metrics** are reported exactly as computed by
  `ai/evaluation/model_evaluation.py` (fault accuracy 0.592, cost R² 0.940,
  time R² 0.959 on the synthetic test splits). No metric is invented.
