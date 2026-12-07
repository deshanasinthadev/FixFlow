# Project structure

| Directory | What to open |
|---|---|
| [frontend/](frontend/) | Next.js demo. `src/app` defines built-in routes, `src/components` contains page components, and `src/server` holds Node services and Drizzle access. |
| [FixFlow UI Design/](<FixFlow UI Design/>) | Original Figma Make React package. Connected mode starts in `src/app/ConnectedWorkspace.tsx` and the offline prototype starts in `src/App.tsx`. |
| [server/](server/) | Connected Node API. Start with `index.mjs` for REST routes, `authentication/` for JWT and passwords, `services/` for workflows, and `config/` for access to MySQL and cloud storage. |
| [database/](database/) | Connected MySQL SQL migrations and synthetic fixture data. The Next demo has its own [schema](frontend/src/server/database/schema.ts) and [seed scripts](frontend/scripts/). |
| [ai/](ai/) | Python training, prediction and tests. Generated model artifacts and any authorized CSV inputs are ignored by Git. |
| [tests/](tests/) | Browser regression harness and Next API checks. Unit and integration tests live alongside their Vite, Node and Python packages. |
| [scripts/](scripts/) | Data-independent model setup and PowerShell launch commands. |

The root guides describe the current state, and the earlier project reports remain available for reference. [File migration map](FILE_MIGRATION_MAP.md) · [Startup guide](STARTUP_GUIDE.md)

## Repository tree

The list includes source, tests, guides and configuration. It excludes dependencies, caches, private database files, environment overrides and generated model artifacts.

~~~text
FixFlow/
├── ai/
│   ├── .gitignore
│   ├── prediction_api.py
│   ├── repair_prediction_model.py
│   ├── test_repair_prediction.py
│   └── train_demo_model.py
├── database/
│   ├── demo-data/
│   │   ├── demo-catalog.mjs
│   │   ├── demo-fixtures.mjs
│   │   └── demo-operations.mjs
│   └── migrations/
│       ├── 001-core.sql
│       ├── 002-operations.sql
│       └── 003-expense-receipts.sql
├── FixFlow UI Design/
│   ├── .figma/
│   │   └── make/
│   │       ├── analyze-routes
│   │       ├── deploy
│   │       ├── deploy-preview
│   │       ├── dev
│   │       ├── dev.json
│   │       ├── format
│   │       ├── install
│   │       ├── langserver
│   │       └── site.json
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── app/
│   │   │   ├── connected-data.ts
│   │   │   ├── ConnectedCommerce.tsx
│   │   │   ├── ConnectedFinancialReport.tsx
│   │   │   ├── ConnectedRecords.tsx
│   │   │   ├── ConnectedWorkspace.tsx
│   │   │   ├── copilot.css
│   │   │   ├── Copilot.tsx
│   │   │   ├── expenseReceipts.ts
│   │   │   ├── routes.test.ts
│   │   │   └── routes.ts
│   │   ├── components/
│   │   │   └── Icon.tsx
│   │   ├── csv/
│   │   │   ├── pipeline.test.ts
│   │   │   └── pipeline.ts
│   │   ├── db/
│   │   │   ├── audit.test.ts
│   │   │   ├── billing.test.ts
│   │   │   ├── business.test.ts
│   │   │   ├── cashSessions.test.ts
│   │   │   ├── dexie.test.ts
│   │   │   ├── dexie.ts
│   │   │   ├── estimates.test.ts
│   │   │   ├── expenses.test.ts
│   │   │   ├── heldSales.test.ts
│   │   │   ├── pos.test.ts
│   │   │   ├── purchasing.test.ts
│   │   │   ├── repairParts.test.ts
│   │   │   ├── repository.ts
│   │   │   ├── schema.test.ts
│   │   │   ├── schema.ts
│   │   │   ├── seed.ts
│   │   │   ├── seedBusiness.ts
│   │   │   ├── store.tsx
│   │   │   └── warranty.test.ts
│   │   ├── domain/
│   │   │   ├── allocation.test.ts
│   │   │   ├── allocation.ts
│   │   │   ├── calculations.ts
│   │   │   ├── domain.test.ts
│   │   │   ├── pageAccess.test.ts
│   │   │   ├── pageAccess.ts
│   │   │   ├── permissions.ts
│   │   │   ├── types.ts
│   │   │   └── workflows.ts
│   │   ├── firebase/
│   │   │   ├── auth.ts
│   │   │   ├── config.ts
│   │   │   ├── errors.ts
│   │   │   ├── firestore.ts
│   │   │   ├── storage.ts
│   │   │   └── types.ts
│   │   ├── lib/
│   │   │   ├── download.ts
│   │   │   └── format.ts
│   │   ├── modules/
│   │   │   ├── audit/
│   │   │   │   └── AuditLogPage.tsx
│   │   │   ├── billing/
│   │   │   │   └── BillingPage.tsx
│   │   │   ├── customers/
│   │   │   │   └── CustomersPage.tsx
│   │   │   ├── dashboard/
│   │   │   │   ├── figures.test.ts
│   │   │   │   └── figures.ts
│   │   │   ├── diagnosis/
│   │   │   │   ├── engine.test.ts
│   │   │   │   └── engine.ts
│   │   │   ├── estimates/
│   │   │   │   └── EstimatesPage.tsx
│   │   │   ├── finance/
│   │   │   │   ├── ExpensesPage.tsx
│   │   │   │   └── ReportsPage.tsx
│   │   │   ├── inventory/
│   │   │   │   └── StockAdjustmentsPage.tsx
│   │   │   ├── notifications/
│   │   │   │   ├── derive.test.ts
│   │   │   │   └── derive.ts
│   │   │   ├── pos/
│   │   │   │   ├── CashRegisterPage.tsx
│   │   │   │   └── SalesPage.tsx
│   │   │   ├── products/
│   │   │   │   ├── ImportWizard.tsx
│   │   │   │   ├── productFields.ts
│   │   │   │   ├── ProductForm.tsx
│   │   │   │   └── ProductsPage.tsx
│   │   │   ├── purchasing/
│   │   │   │   └── PurchasingPage.tsx
│   │   │   ├── repairs/
│   │   │   │   ├── repairView.test.ts
│   │   │   │   ├── repairView.ts
│   │   │   │   └── TechnicianAllocation.tsx
│   │   │   └── warranty/
│   │   │       └── WarrantyPage.tsx
│   │   ├── services/
│   │   │   ├── diagnosisService.ts
│   │   │   ├── invoiceService.ts
│   │   │   ├── notificationService.ts
│   │   │   ├── partsService.ts
│   │   │   ├── paymentService.ts
│   │   │   ├── repairService.ts
│   │   │   ├── technicianService.ts
│   │   │   └── userService.ts
│   │   ├── styles/
│   │   │   └── modules.css
│   │   ├── utils/
│   │   │   ├── firebase-logic.test.ts
│   │   │   ├── formatters.ts
│   │   │   └── validation.ts
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── main.tsx
│   │   └── vite-env.d.ts
│   ├── .env.example
│   ├── .gitattributes
│   ├── .gitignore
│   ├── .mise.toml
│   ├── AGENTS.md
│   ├── CLAUDE.md
│   ├── firestore.rules
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── pnpm-lock.yaml
│   ├── storage.rules
│   ├── tsconfig.json
│   └── vite.config.ts
├── frontend/
│   ├── drizzle/
│   │   └── meta/
│   │       └── _journal.json
│   ├── scripts/
│   │   ├── seed-demo-database.mjs
│   │   └── seed-demo-records.mjs
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/
│   │   │   │   ├── ai/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── checkout/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── dashboard/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── data/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── health/
│   │   │   │   │   └── route.ts
│   │   │   │   └── refund/
│   │   │   │       └── route.ts
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components/
│   │   │   ├── AIPages.tsx
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── FinancePages.tsx
│   │   │   ├── InventoryPages.tsx
│   │   │   ├── RepairAndCustomerPages.tsx
│   │   │   ├── SalesPages.tsx
│   │   │   ├── SharedControls.tsx
│   │   │   ├── SystemPages.tsx
│   │   │   └── WorkspaceLayout.tsx
│   │   ├── lib/
│   │   │   ├── utils.ts
│   │   │   └── workspace-provider.tsx
│   │   └── server/
│   │       ├── database/
│   │       │   ├── demo-connection.ts
│   │       │   ├── index.ts
│   │       │   └── schema.ts
│   │       ├── http.ts
│   │       ├── reporting-service.ts
│   │       └── sales-service.ts
│   ├── .env.example
│   ├── .gitignore
│   ├── eslint.config.mjs
│   ├── next.config.ts
│   ├── package-lock.json
│   ├── package.json
│   ├── postcss.config.mjs
│   └── tsconfig.json
├── scripts/
│   ├── setup/
│   │   └── train-demo-model.mjs
│   └── startup/
│       └── start-fixflow.ps1
├── server/
│   ├── authentication/
│   │   └── jwt-and-passwords.mjs
│   ├── config/
│   │   ├── cloud-storage.mjs
│   │   └── mysql-connection.mjs
│   ├── services/
│   │   ├── catalog.mjs
│   │   ├── commerce.mjs
│   │   ├── copilot-language.mjs
│   │   ├── copilot-provider.mjs
│   │   ├── copilot.mjs
│   │   ├── customers.mjs
│   │   ├── expense-receipts.mjs
│   │   ├── finance.mjs
│   │   ├── operations-store.mjs
│   │   ├── purchasing.mjs
│   │   ├── repair-documents.mjs
│   │   ├── repair-intake.mjs
│   │   ├── repair-progress.mjs
│   │   ├── retail.mjs
│   │   └── technician-allocation.mjs
│   ├── tests/
│   │   ├── auth.test.mjs
│   │   ├── commerce.test.mjs
│   │   ├── copilot.test.mjs
│   │   └── integration.test.mjs
│   ├── .env.demo.example
│   ├── .env.example
│   ├── .gitignore
│   ├── demo-environment.mjs
│   ├── demo-seed.mjs
│   ├── index.mjs
│   ├── package-lock.json
│   ├── package.json
│   └── provision.mjs
├── tests/
│   ├── backend/
│   │   └── next-demo-api.mjs
│   └── browser/
│       ├── browser-smoke.mjs
│       ├── connected-operations.mjs
│       └── next-demo.mjs
├── .gitignore
├── AI_AND_ML_DOCUMENTATION.md
├── AI_ARCHITECTURE.md
├── AI_FEATURES_DOCUMENTATION.md
├── AI_IMPLEMENTATION_GUIDE.md
├── AI_MODEL_DOCUMENTATION.md
├── AI_SECURITY_DOCUMENTATION.md
├── AI_SETUP_GUIDE.md
├── AI_UPGRADE_PLAN.md
├── AI_UPGRADE_STATUS.md
├── API_DOCUMENTATION.md
├── AUDIT-PLAN.md
├── BUTTON_FUNCTIONALITY_REPORT.md
├── CODEBASE_GUIDE.md
├── DATA-PLAN.md
├── DATABASE_DOCUMENTATION.md
├── DATABASE_GUIDE.md
├── DEMO_DATA_REPORT.md
├── DEMO_GUIDE.md
├── FILE_MIGRATION_MAP.md
├── FINAL_PROJECT_STATUS.md
├── FINAL_SYSTEM_AUDIT.md
├── FIREBASE.md
├── FUNCTIONAL_AUDIT_PROGRESS.md
├── FUNCTIONAL_TEST_REPORT.md
├── INSTALLATION_GUIDE.md
├── PROJECT_STRUCTURE.md
├── PROPOSAL_COMPLIANCE_REPORT.md
├── README.md
├── REGRESSION_TEST_REPORT.md
├── REVIEW.md
├── SCREEN-PLAN.md
├── SECURITY_AUDIT.md
├── SIMPLE_PROJECT_EXPLANATION.md
├── SMART_ALLOCATION_DOCUMENTATION.md
├── START_HERE.md
├── STARTUP_GUIDE.md
├── STATUS.md
├── SYSTEM_ARCHITECTURE.md
├── TECHNOLOGY_COMPLIANCE_REPORT.md
├── TECHNOLOGY_GUIDE.md
└── TECHNOLOGY_STACK_VERIFICATION.md
~~~
