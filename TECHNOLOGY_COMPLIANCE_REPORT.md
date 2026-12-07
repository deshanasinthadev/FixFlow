# Technology compliance report

The assessment uses the stack listed in the project request. The connected Vite workspace is the academic implementation. The independently runnable Next demo and browser-local Figma prototype retain their distinct data and sign-in behavior.

| Proposal item | Status | Source and runtime evidence |
|---|---|---|
| React.js | COMPLIANT | [Vite entry](<FixFlow UI Design/src/main.tsx>) and [Next page](frontend/src/app/page.tsx) mount React. Both production builds and Chrome runs were exercised. |
| Node.js | COMPLIANT | [server/index.mjs](server/index.mjs) uses Node HTTP and crypto. [Next handlers](frontend/src/app/api/) execute server-side in Node. Both answered local HTTP requests. |
| Primary MySQL | COMPLIANT | Connected [mysql2](server/config/mysql-connection.mjs) and the [Next Drizzle pool](frontend/src/server/database/) both queried MySQL 8.0.45. The offline prototype uses Dexie and remains a local option. |
| Python ML | PARTIALLY COMPLIANT | The [predictor](ai/prediction_api.py) served the trained synthetic model and returned a fault, cost, duration and advice. A dataset of authorized real repairs and a real-world evaluation were unavailable. |
| REST API | COMPLIANT | The connected app uses GET and POST for resources and actions. The Next data handler implements GET, POST, PUT and DELETE. No PATCH handler is defined for these apps. [Connected router](server/index.mjs) · [Next data handler](frontend/src/app/api/data/route.ts) |
| JWT | COMPLIANT | The connected app signs, verifies and expires JWTs and checks permissions against an active MySQL account. Its tests cover wrong scope and unsigned requests. The loopback Next demo keeps its existing role picker and local session. [JWT code](server/authentication/jwt-and-passwords.mjs) · [Next session](frontend/src/lib/workspace-provider.tsx) |
| Cloud Storage | BLOCKED | The connected Expenses page can use the Google Cloud adapter, and MySQL metadata and authorization were tested with a test double. No configured private bucket or Application Default Credentials were available for a live cloud upload and download. [Adapter](server/config/cloud-storage.mjs) · [Receipt handler](server/services/expense-receipts.mjs) |
| Three layers | COMPLIANT | React calls Node over REST, with server-only SQL or Drizzle and loopback Python inference. [System architecture](SYSTEM_ARCHITECTURE.md) |
| Figma UI/UX prototyping | PARTIALLY COMPLIANT | Figma Make metadata and the original prototype ran locally. The source does not provide a live Figma file or access for checking design frames or a hosted preview. [Figma Make metadata](<FixFlow UI Design/.figma/make/site.json>) |

Evidence and the scope of checks are in the [regression report](REGRESSION_TEST_REPORT.md). Runtime status applies to the configurations tested here.
