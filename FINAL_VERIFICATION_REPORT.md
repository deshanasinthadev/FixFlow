# FixFlow verification

7 December 2026 · CINEC Campus · BSc (Hons) Software Engineering

## Connected application and demo data

The connected application uses [React and Vite](frontend/connected/src/main.tsx), a [Node.js REST API](server/index.mjs), and [MySQL](server/config/mysql-connection.mjs). The API signs JWTs and uses Argon2id for password hashes. The separate [Python prediction service](ai/prediction_api.py) is called by Node. The React workspace retains the repo's [Figma Make configuration](frontend/connected/.figma/make/site.json).

**FIXED AND RETESTED** · At baseline there were no FixFlow HTTP services listening, while the configured MySQL schema already held 100 products, 100 repairs and 62 accounts. The old launcher started two applications backed by different schemas. Starting Vite without `VITE_FIXFLOW_API` selected the IndexedDB prototype, which could never display the MySQL fixtures. After the original launcher started, Chrome displayed the connected data in all three roles. These observations explain the reproduction in this session and identify the alternate entry points. There is no historical browser or network trace identifying which entry point was used in earlier reports.

Run `.START_FIXFLOW.bat --demo` in PowerShell from the repository root with the configured MySQL instance running. The connected app uses [127.0.0.1:4179](http://127.0.0.1:4179/), its Node API uses port 4190, and Python uses port 4191. The verified connected database is `fixflow_demo` on MySQL 8.0.45 at `127.0.0.1:13316`. The separate Next.js demo uses `fixflow_demo_next`.

**PASS** · Executed `npm.cmd --prefix server run demo:seed` against the connected schema and seeded `fixflow_demo_finalqa` from empty for write testing. The additive batches inserted three repair workflow examples and two inventory items through the catalog import service. The check verified all 62 seeded role password hashes and returned zero stock, billing, workflow, retail, purchasing and quotation discrepancies.

| Connected module | MySQL rows |
| --- | ---: |
| Administrator accounts | 2 |
| Technician accounts and capacity profiles | 10 each |
| Customer accounts and profiles | 50 each |
| Registered devices | 82 |
| Repairs, timeline events, deadlines and quality checks | 103 / 383 / 78 / 69 |
| Technician assignments | 78 |
| Diagnostic predictions and technician reviews | 78 / 53 |
| Quotations and quotation lines | 64 / 53 |
| Inventory items and product details | 102 each |
| Suppliers, purchase orders and purchase lines | 15 / 40 / 40 |
| Purchase receipts and supplier payments | 31 / 13 |
| POS sales and sale lines | 75 / 83 |
| Repair and POS invoices | 54 / 75 |
| Repair and POS payments | 49 / 75 |
| Returns and refunds | 15 |
| Stock movements and movement sources | 313 each |
| Expenses | 60 |
| Warranties and claims | 40 / 12 |
| Customer notifications | 435 |
| Support threads, messages and message reads | 30 / 160 / 80 |
| Copilot conversations, messages and action drafts | 30 / 63 / 3 |
| Approved repair knowledge excerpts | 30 |
| Audit entries, inventory imports, held carts and cash sessions | 400 / 1 / 3 / 1 |

## Implementation and verification

- **FIXED AND RETESTED** · Windows startup identifies the connected workspace, checks runtime and service readiness, and only seeds on `--demo`. It reports occupied ports and recognizes a matching running stack. The checkout has a recoverable Git branch at `checkpoint/fixflow-finalization-2026-12-07`.
- **FIXED AND RETESTED** · Connected repair priority, awaiting approval, awaiting parts and ready for collection persist in MySQL. Quotation approval gates departure from the approval stage. Completion requires a passing quality check. Previously supported transitions still work. The repair detail shows the recorded allocation reason to staff.
- **FIXED AND RETESTED** · Dashboard and finance share database-backed report calculations. Today, week, month, year and custom date ranges use UTC. An API test compared one-day custom totals with the corresponding Today report.
- **FIXED AND RETESTED** · POS returns support selecting original invoice lines and quantities. The server apportions the sale discount, restores only returned items and rejects an excessive quantity. Split returns reconcile to the original sale to the cent. Duplicate requests reuse the existing return. Financial reports reverse the original cost of the quantities restored.
- **FIXED AND RETESTED** · JWT logout records the signed token's digest in MySQL until it expires. The integration suite confirmed the old token was rejected and a fresh login worked. Customer and technician access is scoped on the server.
- **FIXED AND RETESTED** · Copilot intent handling covers sales rankings, overdue and pending repairs, available technicians, restocking, business summaries and estimate follow-ups. It uses parameterized queries or validated services. The Chrome journey tested English, Sinhala and Singlish input. The confirmation workflow and ownership were exercised through the API.
- **PASS** · Rebuilt model `2444b66982f19a6c` and called its live health and prediction endpoints through the connected workflow. The model uses field-prefixed tokens with a multinomial naïve Bayes fault classifier and up to five same-fault nearest examples by Jaccard similarity. Weighted neighbors estimate cost and duration and supply repair recommendations. Training used 75 synthetic rows and evaluation used 15 held-out synthetic rows. It classified 15 of 15 held-out examples correctly. Mean absolute errors were LKR 424.39 and 11.33 minutes on those fixtures. Real-shop accuracy was **NOT TESTED**.
- **PASS** · The technician allocator filters for specialization, required skills, availability and projected capacity, then orders by projected utilization. The browser walkthrough assigned Dinuka Rathnayake to a 75-minute laptop repair requiring motherboard and power skills.
- **PASS** · Vite and Next.js production builds, TypeScript, and ESLint. ESLint reports pre-existing warnings. Vite reports a large bundle warning. The connected Vitest suite passed 709 tests and Python passed 2 tests.
- **PASS** · The real-MySQL Node suite exercised authentication, scoping, intake, workflow transitions, stock, quotations, invoicing, partial and duplicate payments, checkout and duplicate returns, supplier orders, financial reports, warranty claims, and attachment metadata with a test storage adapter.
- **PASS** · The connected demo passed 53 Chrome visibility and print checks across administrator, technician and customer views after restart. The production Next.js demo passed 22 populated data API checks and 58 Chrome page checks including refresh. The separate offline prototype passed its browser regression checks and sidebar sweep across all five prototype roles.
- **PASS** · Verified persistence after browser refresh, logout and login, and restarting Vite, Node, Python and MySQL. A graceful restart of the prepared MySQL instance preserved counts and row digests across all 252 FixFlow tables examined, including the connected and Next demo databases.

## Demo access

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@fixflow.demo` | `FixFlow@123` |
| Technician | `technician@fixflow.demo` | `FixFlow@123` |
| Customer | `customer@fixflow.demo` | `FixFlow@123` |

Sample references, demonstration steps and example Copilot prompts are in the [demo guide](docs/guides/DEMO_GUIDE.md).

## Remaining verification

- **BLOCKED** · Live Google Cloud Storage uploads and downloads for repair photos and expense receipts require a configured bucket and Application Default Credentials. Access, accepted formats and metadata persistence passed with a test storage adapter.
- **BLOCKED** · Optional external guidance and live speech or image-analysis integrations were unavailable or unconfigured in this environment. Local Python predictions and MySQL-backed Copilot were exercised independently.
- **NOT TESTED** · Production-like multi-tenant isolation. The connected schema uses a single shop with role and record ownership scoping. The Next.js workspace is a separate synthetic demo.
- **NOT TESTED** · A configured VAT workflow, physical printing and scanner hardware, public QR tracking, every remaining button variant, and access to the external editable Figma prototype.
