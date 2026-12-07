# FixFlow final system audit

> Earlier project notes. [Current regression test report](../testing/REGRESSION_TEST_REPORT.md).

The existing React/Vite application runs as a browser-local repair workspace. Dexie stores data in IndexedDB under `fixflow.demo.v1`. Firebase Auth, Firestore, Storage and the Firebase service modules are present in source, while the application entry point uses Dexie and demo sign-in. The current build is suitable for isolated demonstrations with sample data. **Production deployment with customer or financial records is blocked.**

## Feature inventory

Status applies to the verification described in each row. Repository tests exercise actual Dexie transactions on isolated fake-IndexedDB databases. Browser results come from a separate Chrome profile against the built app.

| Feature | Status | Verification and limits |
| --- | --- | --- |
| Demo sign-in, remembered session and sign-out | FIXED AND RETESTED | Chrome covered invalid credentials, admin/technician/customer sign-in, reload, and logout. Removed the simulated reset flow. Demo accounts share a published password. |
| Passwordless portal code | PASS | Repository token generation, lookup and customer ownership tests passed. Browser token entry and issuance/delivery were outside the smoke run. Portal-code sessions stay in memory, so on reload the app asks for the code again. |
| Production authentication, password recovery, token lifecycle and role enforcement | BLOCKED | The active app has no server-authenticated session. Auth, Firestore, and Storage integration and deployed rules need an isolated Firebase target and application wiring. |
| Hash routing, repair links, role navigation and global repair search | FIXED AND RETESTED | Browser opened the correct repair from the table and search, reloaded a detail and POS route, opened assigned technician work, and exercised customer record selection and an invalid reference. Route units cover malformed encoding. Global search covers repairs and quick actions. |
| Mobile, tablet and desktop | FIXED AND RETESTED | Browser checked for page-width overflow on the customer dashboard at 390, 768 and 1280 px. The portal grid and mobile sign-out access were corrected. Other screens and browser engines need coverage. |
| Admin operating branch | FIXED AND RETESTED | Chrome found the operating branch selector and completed a sale in the default branch. Repository tests verified branch isolation and independent branch sales listing. Full branch switching journeys were outside the run. |
| Dashboard counts, date buckets, revenue, expenses and charts | FIXED AND RETESTED | Dashboard unit tests cover persisted-record inputs, counts, day/month buckets, cash receipts and reversals, and outstanding repair time. Calendar bucketing follows the browser's local time. |
| Customer registration, duplicate phone validation, device registration, repair intake and history | PASS | Business and repair repository tests cover creation, relationships and history. The intake wizard's creation flow still needs browser coverage. |
| Customer lookup, account edit, devices and work history | PASS | Customer and device repositories and related tests passed. The staff customer-page buttons and exports still need browser coverage. |
| Repair board, filters and CSV export | NOT TESTED | Board grouping, scope and view adapters have unit coverage. Browser smoke covered the repairs table and search. It did not exercise the board interactions, list filters or repair export. |
| Repair assignment, valid status transitions, approval gate and collection | PASS | Repository/domain tests cover assignment, role-transition predicates, status history, and completion states. Browser smoke opened details. Full reassignment and handover were outside the run. |
| Job-specific diagnostic reports, testing forms, QC sign-off, photo capture and approval evidence | FAIL | Dedicated screens or persisted fields for these workflows are incomplete. Repair status includes Testing and the standalone assistant offers local suggestions. |
| Estimates, send, approval, rejection, revision | FIXED AND RETESTED | Estimate and approval repository tests cover valid and invalid transitions and the repair work-start gate. The portal filters drafts and the decision form uses the portal channel. Customer approval UI needs a dedicated browser journey. |
| Repair parts usage and stock restoration | PASS | Repository tests cover branch checks, quantity validation, ledger movements, add/remove, costs and transaction failures. |
| Inventory catalogue, CRUD, CSV import/export, stock adjustments and undo | FIXED AND RETESTED | Local repository, CSV, migration and rollback tests passed. SKU lookup and seeded stock now agree on the Colombo branch ID. Hardware scans and browser import/export still need coverage. |
| Suppliers, purchase orders, receiving, and stock reconciliation | PASS | Purchasing repository tests cover supplier and order workflows, partial receipts and stock movements. Supplier and purchase-order forms still need browser coverage. |
| POS checkout, SKU entry, services and receipts | FIXED AND RETESTED | Chrome exercised F2 focus, SKU entry, checkout and receipt visibility across reloads. Repository tests cover branch constraints, duplicate lines, services, inventory, rollback and idempotency. Physical scanner hardware and print output were outside the run. |
| Cash register and held sales | PASS | Repository suite covers floats, expected cash, variance, opening/closing and held carts. Full drawer and held-cart UI flows were outside the smoke run. |
| POS refunds | FIXED AND RETESTED | Repository tests cover partial and full refunds, optional goods returns and duplicate-restock prevention. Cashier UI checks whether the role can refund. Per-item return quantities are incomplete. |
| Repair invoices, discounts, partial payments, reversals and receivables | PASS | Billing and domain suites verify document amounts, lifecycle, atomic payments, overpayment rejection, reversal records and outstanding balance. Connected payment processing and printed invoice layout were outside the run. |
| Expense entry and financial reports | PASS | Expense repository and finance calculation tests passed. Repair revenue uses payment timestamps and reversals, and customer outstanding uses issued invoice balances. Date-range report UI, complete POS refund accounting, and business reconciliation still need verification. |
| Staff warranty cover, policies, claims and decisions | PASS | Warranty repository tests cover expiry, issue, claim transitions and search. Staff warranty UI and branch isolation need deeper checks. |
| Warranty role and branch isolation | FAIL | Static review found that the staff warranty screen reads across branches and exposes management actions on the view route. Release requires explicit actor and branch checks. |
| Customer warranty and claims UI | FAIL | The current warranty screen is built for staff, and customer navigation no longer points to it. A customer-scoped warranty UI remains missing. |
| Local diagnosis suggestions | PASS | Diagnostic rules passed unit tests. Chrome ran symptom analysis and displayed inspection suggestions with a local rule-base label. |
| Remote AI connectivity, inference, provenance, data minimization and service errors | BLOCKED | The shipped workspace has no authenticated remote provider. The provider interface exists, and the local results have rule-base provenance. No remote response was simulated or tested. |
| Notifications and audit trail | PASS | Derived notification tests and transactional audit tests passed. The navigation's fixed notification count was removed. Push, email and SMS delivery remain absent. |
| Profile | NOT TESTED | A read-only profile displays the active demo account. Profile editing is unavailable. |
| Other documented or previously visible modules | FAIL | Stock Transfers, Branch Operations, Branches administration, Team, User Management, Permissions, Workflow Settings, Integration Settings, Settings, AI Assistant, Payables, Cashbook, Paid Deliveries, Repair History as a standalone page, Testing as a standalone page, Parts as a standalone page, Staff Customer Portal administration and Support lacked functional screens. Unfinished entries were removed from navigation. Record history, repair parts and the customer repairs view remain available within their workflows. |

## Findings and changes

- Repair actions omitted the job number and an unknown customer link silently opened a different job. Table, board, search and customer links now carry the identifier. Staff details check the viewer's scoped jobs. Invalid references show the missing-record state.
- Hash reloads changed acronym casing and malformed escapes could interrupt route parsing. Routes now resolve against the actual allowed labels and reject malformed encodings. Logout clears the cart and search state.
- Operational lookups passed an all-branches value where a concrete branch was required. An admin operating-branch picker now scopes branch-dependent operations while the admin dashboard remains business-wide.
- Legacy inventory and the repair database named the same Colombo branch differently. IndexedDB v12 updates the legacy branch IDs on products, movements and CSV undo snapshots. The migration test checks upgrade, undo and reopened reads with stable product and movement IDs. Existing stock and history are preserved.
- Repeated POS lines could pass stock checks separately and then compute each adjustment from the same opening count. Checkout now aggregates quantities and validates branch ownership. Services can be sold and refunded without adjusting stock. Repeated partial refunds can restore a sale's stock once.
- The reports and dashboard assigned repair payments to the invoice issue period. Both use actual receipt and reversal timestamps. Day/month keys use a consistent local calendar and malformed record dates are skipped. Invoice lists read matching payments in one transaction, replacing a payment query per invoice.
- The customer dashboard drew its outstanding total from POS sales. It now uses active issued invoice balances. Customer-facing billing and estimates hide drafts, and the local estimate decision records use the portal channel.
- The login screen simulated successful password resets. That flow and its claims were removed. The UI identifies local demo accounts and local rule-based diagnosis. The environment example no longer offers a browser-bundled variable for an AI secret.
- The Vite dev and preview servers accepted any host and bound to all interfaces by default. They now bind to loopback and use Vite's host checks. Figma and tunnel deployments can set `FIGMA_DEV_SERVER_HOST` and a comma-separated `FIGMA_ALLOWED_HOSTS`.
- Mobile Chrome revealed portal grid overflow. The portal tracks can now shrink and the top bar keeps access to the account menu on small screens.

## API, database and security verification

The active browser app exposes no application HTTP API routes. API-style tests exercised the Dexie repository methods and domain functions. Firebase SDK wrappers cover Auth, Firestore, and Storage plus repair, technician, user, parts, invoice, payment, notification and diagnosis services. Live endpoint and Firebase rule execution remain **BLOCKED**. The local environment had no Firebase project settings or remote AI provider configured for this app.

Database tests used isolated IndexedDB names, and Chrome used a fresh temporary profile. They covered schema upgrade, seed idempotency, relationship checks, unique identifiers, transactional stock and payment updates, rollback, and persisted receipts after reload. IndexedDB relationships are enforced through repository logic. Full migration replay from every historical version, large datasets, backup and recovery, multi-user concurrency and hosted data persistence were **NOT TESTED**.

Client route and record scoping received defensive review and regression testing. Browser-local sign-in and client-side checks are UI controls. Production requires authenticated backend enforcement and authoritative data storage. Firebase rule edits narrow storage reads by owner and role, limit image uploads to the supported formats, scope technician diagnoses to assigned jobs and restrict access to internal spare-part data. These edits need emulator and staging verification, including tenant boundaries and Firebase download URLs. The running app uses IndexedDB and has no SQL endpoint. Production XSS, CSRF and authorization clearance require dedicated verification. No real records or production systems were used for testing.

## Setup and verification

From the repository root on Windows, use Node 22 or later and the project-pinned pnpm 10.34.3.

```powershell
Set-Location 'frontend/connected'
corepack.cmd pnpm@10.34.3 install --frozen-lockfile
corepack.cmd pnpm@10.34.3 run typecheck
corepack.cmd pnpm@10.34.3 test
corepack.cmd pnpm@10.34.3 run build
corepack.cmd pnpm@10.34.3 run preview --host 127.0.0.1 --port 4179 --strictPort
```

In a second PowerShell session from the repository root, run `node tests/browser/browser-smoke.mjs`. The smoke script requires Chrome. Set `FIXFLOW_CHROME_PATH` if Chrome is installed at a different path. For development, run `corepack.cmd pnpm@10.34.3 run dev --host 127.0.0.1`. The browser-local workspace needs no environment credentials. Firebase and AI integration work should use separate test services and server-held credentials.

## Files modified

- Application and browser QA: `src/App.tsx`, `src/index.css`, `src/app/routes.ts`, `src/app/routes.test.ts`, `tests/browser/browser-smoke.mjs`.
- Storage and POS: `src/db/dexie.ts`, `src/db/dexie.test.ts`, `src/db/pos.test.ts`, `src/db/seed.ts`, `src/domain/types.ts`, `src/modules/pos/SalesPage.tsx`.
- Billing and reporting: `src/modules/billing/BillingPage.tsx`, `src/modules/estimates/EstimatesPage.tsx`, `src/modules/dashboard/figures.ts`, `src/modules/dashboard/figures.test.ts`, `src/modules/finance/ReportsPage.tsx`.
- Setup and dependencies: `.env.example`, `package.json`, `pnpm-lock.yaml`, `package-lock.json`, `vite.config.ts`.
- Firebase rule review: `firestore.rules`, `storage.rules`.

## Browser coverage

Chrome opened the sidebar routes available to Admin (25), Manager (20) and Cashier (11), including their dashboards. The smoke scenario also exercised assigned technician work and customer repair tracking. The scenario asserted the selected repair ID, persisted receipt number, page role, page-width overflow and absence of uncaught browser exceptions. Opening a page establishes a navigation smoke result. The table above records deeper workflow verification separately.

## Build and performance

| Check | Status | Result |
| --- | --- | --- |
| Clean dependency installation | PASS | pnpm 10.34.3 installed the pinned graph in an isolated verification directory and in the workspace. Node 24.19.0 was used. The regenerated npm lock also passed `npm ci --dry-run`. |
| TypeScript | PASS | `tsc --noEmit` exited 0 against the clean installation. |
| Automated suite | PASS | 704 tests passed across 22 files. The Firebase suite exercises service logic locally and does not connect to Firebase. |
| Production build and startup | PASS | Vite 8.0.5 built successfully. A fresh preview process served the production build and passed the Chrome smoke scenario. |
| Lint | NOT TESTED | This repository has no lint script. `git diff --check` passed and the added browser smoke script was formatted with the repository formatter. |
| Performance smoke | PASS | The final local run measured 1.82 s to the sign-in screen and 124 ms from checkout click to receipt. An earlier run measured 5.24 s and 117 ms. The main JavaScript asset was 670.01 kB, or 188.59 kB gzipped, and Vite flagged it for size. These are local spot measurements. |
| Load, production latency and capacity | NOT TESTED | No staging load test or large-catalogue benchmark was run. |
| Dependency advisories | FAIL | Zod moved from 4.6.5 to 4.6.7, above the affected range for the initial high-severity advisory. The npm registry's advisory endpoint still reported findings for locked versions of Vite, `@grpc/grpc-js`, `re2js`, `source-map-js` and `websocket-driver` in the pnpm graph. The npm lock audit also reported five high-severity entries and one critical entry, including transitive effects. A patched and retested dependency graph is a release requirement. |

## Release decision

Keep deployment limited to sample-data environments until production authentication, tenant and branch authorization, backend connectivity, and hosted data recovery are verified. Release also requires completing documented workflow gaps and verifying the relevant browser journeys on a configured staging environment.
