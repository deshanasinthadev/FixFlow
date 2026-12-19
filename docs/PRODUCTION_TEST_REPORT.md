# Production readiness — test report

Verification of the **customer build** (single-port, packaged release) rather than
the development setup. Date: 2026-12-19.

Environment used for the run: Linux sandbox, Node.js 22.22, Python 3.11,
bundled MySQL-compatible engine (DuckDB backend), release folder installed from
scratch in a clean directory.

## 1. Build

| Check | Result |
|-------|--------|
| `npm run build` (frontend: typecheck + Vite production build) | ✅ 65 modules, 490 kB of assets |
| `npm run build` (backend: esbuild bundle) | ✅ `backend/dist/server.mjs` 99 kB, `cli.mjs` 85 kB |
| Production dependencies installed with `npm ci --omit=dev` | ✅ no dev/build tools shipped |
| `node scripts/package-release.mjs` | ✅ folder 99.6 MB, `FixFlow-1.0.0-win64.zip` 92.8 MB (incl. 23 offline Python wheels) |

## 2. Fresh installation (simulated customer PC)

```
node scripts/fixflow.mjs setup     # creates backend/.env + secret, builds, venv, DB, seed
node scripts/fixflow.mjs start     # database + AI + web app
```

| Check | Result |
|-------|--------|
| `backend/.env` created with a unique `TOKEN_SECRET` | ✅ |
| Python environment created and packages installed | ✅ |
| Database migrated (31 tables) | ✅ |
| Starter data inserted (346 rows) | ✅ |
| All three services healthy | ✅ |
| App served on one port (8080) | ✅ |
| Second `start` while running | ✅ reports “already running”, no duplicate process |
| `stop` | ✅ all child processes terminated |

## 3. Automated test suites

| Suite | Result |
|-------|--------|
| `tests/backend/apiSmokeTest.cjs` | ✅ **12/12** — health, JWT login/verify, auth gates, state read, AI proxy |
| `tests/database/dataIntegrityTest.cjs` | ✅ **12/12** — every table populated, relationships, seeder idempotency |
| `tests/ai/ml_test.py` | ✅ **6/6** — fault/cost/time models, confidence ranges |
| `tests/e2e/productionSmokeTest.cjs` | ⏳ requires a Chromium-capable machine (not available in the build sandbox) — run it on the shop PC |

New checks added for the customer build:

* `GET /api/state` and `POST /api/seed` **require a signed-in user** (401 without a token).
* The frontend loads business data **only after sign-in** (login screen never sees customer records).

## 4. Operations verified

| Operation | Result |
|-----------|--------|
| `backup` while the app is running | ✅ 343 rows + 3 settings written, services stay up |
| `reset --yes` | ✅ 29 business tables cleared, users/branches/settings kept |
| `restore <backup>` | ✅ 322 rows inserted, 21 updated, no data loss |
| `set-password` | ✅ old demo password rejected (401), new password accepted (200) |
| `status` | ✅ reports database, AI and web app state |
| Restart persistence | ✅ all records survive stop/start (database file on disk) |

## 5. Fixes made for the customer build

| Issue | Fix |
|-------|-----|
| API and frontend needed two servers/ports | The API now serves `frontend/dist` and the SPA fallback on **one port** |
| Business data readable without login | `GET /api/state` + `POST /api/seed` now require a JWT; the UI loads state after sign-in |
| Empty page title, missing favicon | `index.html` title/lang/favicon + `public/favicon.svg` |
| Default JWT secret in `.env.example` | `setup` generates a unique 64-character secret on first run |
| Demo logins shown in a real installation | Customer build is compiled with `VITE_HIDE_DEMO_ACCOUNTS=true` |
| No MySQL → app unusable | `DB_MODE=auto` starts the bundled MySQL-compatible engine automatically |
| AI models trained on a different scikit-learn version | models retrained with the pinned scikit-learn 1.6.1 (no version warnings) |
| Stale `dbctl.sh` paths | corrected to `scripts/database/…` and the `ai/.venv` interpreter |
| Manual, multi-window start-up | `FixFlow.bat` / `FixFlow.sh` / `Setup FixFlow.bat` / `Stop FixFlow.bat` + service manager |
| No customer documentation | `DEPLOYMENT_GUIDE.md`, `CUSTOMER_GUIDE_SI.md`, `README-FIRST.txt` |
