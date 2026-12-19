# Project Structure

The repository is organized into six top-level areas so anyone can find any
component immediately. Old paths from before the restructuring are listed in
[docs/FILE_MIGRATION_MAP.md](./docs/FILE_MIGRATION_MAP.md).

## Complete folder tree

```
FixFlow/
│
├── frontend/                     React.js UI (presentation layer)
│   ├── index.html                  page shell
│   ├── vite.config.ts              dev server + /api and /ai proxies
│   ├── package.json                frontend dependencies + scripts
│   └── src/
│       ├── main.tsx                app entry point
│       ├── App.tsx                 routes: URL → page component
│       ├── styles/
│       │   └── index.css           global styles (Tailwind + dark theme)
│       ├── pages/                  ONE FILE PER SCREEN (30 pages)
│       │   ├── LoginPage.tsx         sign-in with demo role shortcuts
│       │   ├── DashboardPage.tsx     metrics + charts
│       │   ├── RepairsPage.tsx       repair job list
│       │   ├── RepairBoardPage.tsx   repairs grouped by workflow stage
│       │   ├── RepairIntakePage.tsx  new repair request (step form)
│       │   ├── RepairDetailPage.tsx  one repair in detail
│       │   ├── POSPage.tsx           point-of-sale checkout
│       │   ├── SalesPage.tsx         sales history
│       │   ├── InventoryPage.tsx     stock levels
│       │   ├── MovementsPage.tsx     stock movements
│       │   ├── CustomersPage.tsx     customer directory + create form
│       │   ├── DevicesPage.tsx       customer devices
│       │   ├── InvoicesPage.tsx      invoices + balances
│       │   ├── PaymentsPage.tsx      payments
│       │   ├── ReturnsPage.tsx       returns & refunds
│       │   ├── FinancePage.tsx       profit & loss
│       │   ├── ExpensesPage.tsx      expenses
│       │   ├── SuppliersPage.tsx     suppliers
│       │   ├── PurchaseOrdersPage.tsx  purchasing
│       │   ├── WarrantiesPage.tsx    warranties
│       │   ├── ClaimsPage.tsx        warranty claims
│       │   ├── ReportsPage.tsx       business reports
│       │   ├── NotificationsPage.tsx notifications
│       │   ├── BranchesPage.tsx      branches
│       │   ├── StaffPage.tsx         staff & permissions
│       │   ├── AuditPage.tsx         audit logs
│       │   ├── SettingsPage.tsx      settings + demo maintenance
│       │   ├── AIAssistantPage.tsx   AI chatbot
│       │   ├── AIDiagnosisPage.tsx   AI fault diagnosis
│       │   ├── PortalPage.tsx        customer portal
│       │   └── repairHelpers.ts      shared helpers for repair pages
│       ├── components/           reusable UI building blocks
│       │   ├── ui/index.tsx        Button, Card, Table, Modal, Badge…
│       │   ├── ui/Icon.tsx         icon set
│       │   ├── charts.tsx          dashboard charts
│       │   └── RecordsView.tsx     standard table view + page helpers
│       ├── layouts/
│       │   └── AppShell.tsx        sidebar, header, breadcrumbs, notifications
│       ├── app/                  application core
│       │   ├── store.tsx           global state + MySQL sync (run/save)
│       │   ├── router.ts           URL parsing
│       │   └── navigation.ts       sidebar menu + permissions per role
│       ├── domain/               business rules (pure functions)
│       │   ├── types.ts            data model (Customer, RepairJob, Sale…)
│       │   ├── calculations.ts     totals, stock, profit calculations
│       │   ├── money.ts            cent-based money helpers
│       │   ├── permissions.ts      role/branch scoping rules
│       │   └── workflows.ts        repair stages, document numbering
│       ├── services/             business workflows + API client
│       │   ├── api.ts              REST client (fetch wrappers)
│       │   ├── repairService.ts    repair workflows + technician allocation
│       │   └── salesService.ts     POS sale, customer, refund workflows
│       └── lib/
│           ├── auth.tsx            login session (JWT) provider
│           └── format.ts           money/date formatting
│
├── backend/                      Node.js REST API (business logic layer)
│   ├── package.json                backend dependencies + scripts
│   ├── .env.example                DB connection + secret template
│   └── src/
│       ├── server.ts               entry point (Express app, port 5174)
│       ├── cli.ts                  admin CLI: migrate|seed|counts|ping|db:dump
│       ├── config/
│       │   └── appConfig.ts         environment configuration
│       ├── routes/                 REST API endpoints (one file per group)
│       │   ├── systemRoutes.ts       /api/health, /api/stats, /api/files
│       │   ├── authRoutes.ts         /api/auth/login, /api/auth/me
│       │   ├── stateRoutes.ts        /api/state (load/save), /api/seed
│       │   ├── businessRoutes.ts     /api/fn/:name business functions
│       │   └── aiRoutes.ts           /api/ai/* (diagnose, chat, ML predictions)
│       ├── authentication/
│       │   └── authService.ts       JWT creation/verification, login, RBAC
│       ├── database/
│       │   ├── connection.ts        MySQL connection pool (mysql2)
│       │   ├── schema.ts            table definitions + migration
│       │   ├── stateSyncService.ts  app state ↔ MySQL tables (diff sync)
│       │   └── demoDataService.ts   idempotent demo seeder
│       └── services/
│           ├── aiService.ts         REST client for the Python AI service
│           └── fileStorageService.ts  cloud storage adapter (local/S3)
│
├── database/                     everything about the MySQL database
│   ├── schema/
│   │   └── schema.sql              all CREATE TABLE statements (generated, loadable)
│   └── demo-data/
│       ├── seedDemoData.ts         the demo dataset (single source of truth)
│       └── seed_demo_data.sql      demo records as INSERT statements (generated)
│
├── ai/                           Python AI + Machine Learning
│   ├── app.py                      FastAPI service (port 8090)
│   ├── requirements.txt            Python dependencies
│   ├── fault_prediction.py         ML fault classification
│   ├── cost_prediction.py          ML repair cost estimation
│   ├── time_prediction.py          ML repair time estimation
│   ├── datasets/
│   │   ├── generate_datasets.py    generates the synthetic training data
│   │   ├── fault_dataset.csv       fault classification data
│   │   ├── cost_dataset.csv        cost estimation data
│   │   └── time_dataset.csv        time estimation data
│   ├── training/
│   │   ├── data_preprocessing.py   shared feature encoding + model save/load
│   │   ├── train_fault_model.py    trains the fault classifier
│   │   ├── train_cost_model.py     trains the cost regressor
│   │   └── train_time_model.py     trains the time regressor
│   ├── models/                     trained model files (.joblib)
│   │   ├── fault_model.joblib
│   │   ├── cost_model.joblib
│   │   └── time_model.joblib
│   └── evaluation/
│       ├── model_evaluation.py     computes real accuracy/MAE/R² metrics
│       ├── evaluation_report.md    generated metrics report
│       └── evaluation_results.json generated metrics (machine-readable)
│
├── tests/                        automated tests
│   ├── e2e/                        browser end-to-end tests (puppeteer)
│   │   ├── test.cjs                opens every page, creates records, screenshots
│   │   └── productionSmokeTest.cjs customer build: login → data → reload → sign-out
│   ├── backend/
│   │   └── apiSmokeTest.cjs        REST API + JWT checks
│   ├── database/
│   │   └── dataIntegrityTest.cjs   row counts, demo records, seeder idempotency
│   └── ai/
│       └── ml_test.py              ML prediction checks + example inputs/outputs
│
├── scripts/                      helper scripts
│   ├── fixflow.mjs                 service manager (setup/start/stop/backup/restore/reset)
│   ├── package-release.mjs         builds the customer release folder + zip
│   ├── windows-shortcut.ps1        desktop shortcut created by "Setup FixFlow.bat"
│   ├── database/
│   │   ├── dbctl.sh                start/stop the bundled database alone
│   │   └── mysql_server.py         bundled MySQL-protocol engine (mysql-mimic + DuckDB)
│   ├── diagnostics/
│   │   └── probe.cjs               connectivity probe
│   ├── restructure_frontend.py     (historical) one-time folder restructure tool
│   └── stop_services.sh            stop running dev services
│
├── docs/                         all documentation
│   ├── architecture/SYSTEM_ARCHITECTURE.md
│   ├── diagrams/SYSTEM_FLOWS.md
│   ├── DATABASE_GUIDE.md
│   ├── AI_IMPLEMENTATION_GUIDE.md
│   ├── TECHNOLOGY_COMPLIANCE_REPORT.md
│   ├── FILE_MIGRATION_MAP.md
│   ├── SIMPLE_PROJECT_EXPLANATION.md   (presentation & viva guide)
│   ├── STARTUP_GUIDE.md
│   ├── DEPLOYMENT_GUIDE.md           install + operate on a shop PC
│   ├── CUSTOMER_GUIDE_SI.md          සිංහල customer guide
│   ├── PRODUCTION_TEST_REPORT.md     customer-build verification results
│   ├── REGRESSION_TEST_REPORT.md
│   ├── evidence/                     screenshots + test evidence of the demo-data fix
│   └── legacy/                       old unused implementations (archived, see its README)
│
├── FixFlow.bat                   customer launcher — double-click (Windows)
├── Setup FixFlow.bat             first-time setup / repair (Windows)
├── Stop FixFlow.bat              stop the services (Windows)
├── FixFlow.sh                    customer launcher (Linux/macOS)
├── README-FIRST.txt              one-page quick start shipped to the customer
├── START_DEMO.bat                developer startup, hot reload (Windows)
├── start_demo.sh                 developer startup, hot reload (Linux/macOS)
├── README.md                     project overview
├── START_HERE.md                 read this first
├── PROJECT_STRUCTURE.md          this file
├── CODEBASE_GUIDE.md             feature → code map
└── TECHNOLOGY_GUIDE.md           technology explanations
```

## One-line summary of each top-level folder

- **`frontend/`** — the React.js user interface (everything the user sees).
- **`backend/`** — the Node.js REST API (login, business workflows, database access).
- **`database/`** — the MySQL schema and demo data in one place.
- **`ai/`** — the Python AI service: rules + trained machine-learning models.
- **`tests/`** — automated tests for every layer.
- **`scripts/`** — service manager, release packager and the bundled database engine.
- **`docs/`** — every guide and report.

## What was intentionally NOT changed

- The UI design (dark theme, colors, layouts, components) is untouched.
- Business calculations, repair workflows and the existing AI rule engine are untouched.
- Database records and demo data are untouched (the seeder never deletes).
- Framework-required files (`index.html`, `vite.config.ts`, `package.json`, …) keep
  their standard names and locations.
