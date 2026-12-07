# Project path map

| Previous location | Current location | Purpose |
|---|---|---|
| `FixFlow UI Design/` | [`frontend/connected/`](../../frontend/connected/) | The connected Vite React frontend is launched by the main demo; the same package also contains the offline prototype. It is an active app, not an unused Figma mockup, so its source was preserved. |
| `server/` | [`server/`](../../server/) | The active Node REST API, authentication and business services. Its existing `.demo-runtime` path contains the configured local MySQL data directory, so the folder was deliberately not renamed. |
| `frontend/` | [`frontend/`](../../frontend/) | The independently runnable Next.js demo, with its own API routes, MySQL schema and demo seed scripts. It remains available rather than being archived because the launcher and its tests use it. |
| Root project Markdown files | [`docs/`](../) | Documentation is grouped into `ai/`, `api/`, `architecture/`, `audit-reports/`, `database/`, `guides/` and `testing/`. `README.md` and `START_HERE.md` remain at the root. |

No frontend or backend implementation was discarded or merged. The connected app and Next.js app are separate implementations with different startup paths, sign-in behavior and MySQL schemas; the offline prototype is a third mode within the Vite package. The Firebase SDK helpers and rules remain as unwired legacy source because their removal would require a separate retirement decision and could affect existing tests/type-checking.
