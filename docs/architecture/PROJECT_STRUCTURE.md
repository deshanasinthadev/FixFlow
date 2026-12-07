# Project structure

## Which application is which?

The [Windows launcher](../../START_DEMO.bat) currently starts both demos. The **primary academic workspace** is the connected Vite React app, the Node REST API and the Python predictor. The Next.js app is a separate, preserved full-stack demo; it has its own API routes, MySQL schema and seeder. The offline prototype is a mode of the Vite app, not another package.

| Folder | Purpose |
|---|---|
| [frontend/connected/](../../frontend/connected/) | Primary React/Vite frontend. `src/main.tsx` selects connected REST mode when `VITE_FIXFLOW_API` is set, otherwise it starts the offline IndexedDB prototype. |
| [frontend/](../../frontend/) | Separate Next.js demo. Its `src/app` contains pages and API routes, and `scripts/` contains its demo database seeders. |
| [server/](../../server/) | Primary Node.js REST API, business logic, JWT authentication, MySQL connection and optional cloud storage adapter. |
| [database/](../../database/) | Primary MySQL migrations and demo fixtures. |
| [ai/](../../ai/) | Python model training, fault/cost/time prediction, HTTP service and tests. |
| [tests/](../../tests/) | Browser regression checks and Next.js API checks. Unit tests stay next to their source in the app packages. |
| [scripts/](../../scripts/) | Shared Windows startup and demo model setup. |
| [docs/](../) | Architecture, AI, database, API, guide, test and audit documentation. |

## Data and startup

The connected API uses `fixflow_demo`, seeded by [server/demo-seed.mjs](../../server/demo-seed.mjs) using fixtures under [database/demo-data/](../../database/demo-data/). The Next.js demo uses the independent `fixflow_demo_next` schema and seeds under [frontend/scripts/](../../frontend/scripts/). These databases are intentionally separate; their records and login behavior must not be merged.

Run [START_DEMO.bat](../../START_DEMO.bat) from the repository root after the configured local MySQL service is running. It checks MySQL and application ports before starting the Python predictor, Node API and both frontends. It uses additive seeders and does not reset the database. See the [startup guide](../guides/STARTUP_GUIDE.md).

## Tree

```text
FixFlow/
├── frontend/
│   ├── connected/       # Primary React/Vite app and offline prototype
│   ├── src/             # Separate Next.js demo
│   ├── scripts/         # Next.js demo seeders
│   └── package.json     # Starts/builds Next.js demo
├── server/              # Node REST API, auth and business services
├── database/
│   ├── migrations/      # MySQL SQL schema changes
│   └── demo-data/       # Connected demo fixtures
├── ai/                  # Python ML training, prediction and tests
├── tests/               # Browser and Next API checks
├── scripts/             # Startup and model setup
├── docs/                # Project documentation by topic
├── .vscode/settings.json
├── README.md
├── START_HERE.md
└── START_DEMO.bat
```

Generated dependencies, builds, caches, coverage and local environment files remain in their framework-specific locations and are hidden from the VS Code Explorer by [workspace settings](../../.vscode/settings.json). The Vite project's `AGENTS.md` stays beside its source so its instruction scope remains local to that app.
