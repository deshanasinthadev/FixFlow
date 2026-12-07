# Technology guide

| Technology | Where to look | What it does |
|---|---|---|
| React and TypeScript | [Vite entry](<../../frontend/connected/src/main.tsx>) and [Next.js page](../../frontend/src/app/page.tsx) | Render the dark-theme workspaces. TypeScript checks props and data shapes at build time. |
| CSS, Tailwind and HTML | [Vite CSS](<../../frontend/connected/src/index.css>), [Vite HTML](<../../frontend/connected/index.html>), [Next CSS](../../frontend/src/app/globals.css) | Define the existing visuals and layout. Next uses Tailwind and PostCSS. |
| Node.js and JavaScript | [Connected HTTP server](../../server/index.mjs), [Next Route Handlers](../../frontend/src/app/api) | Validate requests and run workflows. Node 24 also runs the test runner and seed scripts. |
| MySQL and SQL | [SQL migrations](../../database/migrations), [connection](../../server/config/mysql-connection.mjs), [Next Drizzle schema](../../frontend/src/server/database/schema.ts) | Persist related records using InnoDB and transactions. Both Node applications use `mysql2`. |
| Python | [Training and prediction](../../ai/repair_prediction_model.py), [HTTP service](../../ai/prediction_api.py) | Train multinomial naive Bayes and derive matched repair estimates with the standard library. |
| REST and JWT | [Connected API](../../server/index.mjs), [signing and hashing](../../server/authentication/jwt-and-passwords.mjs) | JSON requests, status codes, 15-minute signed bearer tokens and Argon2id password hashes. |
| Cloud Storage | [Cloud adapter](../../server/config/cloud-storage.mjs), [receipt service](../../server/services/expense-receipts.mjs) | Store receipt bytes in a configured private Google Cloud Storage bucket. MySQL stores metadata. [Official authentication documentation](https://docs.cloud.google.com/storage/docs/authentication) |
| Figma Make | [Project metadata](<../../frontend/connected/.figma/make/site.json>) and [Vite configuration](<../../frontend/connected/vite.config.ts>) | Retains the original prototype configuration and React implementation in one package. |
| PowerShell, Bash and configuration files | [Startup script](../../scripts/startup/start-fixflow.ps1), [Figma Make launch scripts](<../../frontend/connected/.figma/make>), package manifests and the model artifact | PowerShell starts the local processes. Bash is used by the retained Figma Make tooling. JSON, YAML and TOML describe configuration and stored data. |

## Main supporting dependencies

- [Vite package](<../../frontend/connected/package.json>) uses Vite, TypeScript, Tailwind, Dexie for offline IndexedDB, Papa Parse for CSV, Zod for validation and Vitest with fake-indexeddb for local tests. Firebase SDK helpers and rules are retained in the prototype source. Vitest and Chrome exercise it locally.
- [Next package](../../frontend/package.json) uses Next.js App Router, React, Tailwind/PostCSS, Lucide icons, Recharts, date-fns and Drizzle. ESLint and TypeScript support development.
- [Connected API package](../../server/package.json) uses Node's HTTP server, crypto and test runner, `mysql2`, and the Google Cloud Storage SDK. Copilot's optional Ollama adapter uses loopback HTTP when explicitly configured in the connected API. The demo disables that provider.
