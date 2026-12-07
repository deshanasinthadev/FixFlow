# Legacy implementations (archived — NOT used by the running app)

This folder holds earlier prototype implementations that were superseded by the
current MySQL-based system. They are kept only as historical reference and are
**not part of the running FixFlow application**. Nothing here is executed.

| Folder / file | What it was | Why it was replaced |
|---------------|-------------|---------------------|
| `firebase-backend/` | Firebase Cloud Functions + Firestore (3,200 lines) | The academic proposal requires **Node.js + MySQL**. Firestore is a NoSQL cloud database — non-compliant. Its functions were never wired to the current UI. |
| `cloudflare-workers/` | Cloudflare Workers API (used firebase-admin) | Wrong runtime/DB for the proposal; duplicated the backend; unused. |
| `deploy.sh` | Firebase deployment script | Belongs to the Firebase prototype. |
| `DEPLOYMENT_PLAN.md`, `ENVIRONMENT_SETUP.md`, `DATABASE-PLAN.md` | Planning docs for the Firestore prototype | Out of date; superseded by `docs/STARTUP_GUIDE.md` and `docs/DATABASE_GUIDE.md`. |
| `frontend-localstorage-persistence.ts` | Browser localStorage persistence layer (was `src/persistence/storage.ts`) | Dead code — replaced by the MySQL REST API (`backend/src/database/stateSyncService.ts`). localStorage is not an allowed primary database. |

The single, authoritative backend is **`backend/`** (Node.js + Express + MySQL).
See [../FILE_MIGRATION_MAP.md](../FILE_MIGRATION_MAP.md) for where everything moved.
