# Start here

A customer brings in a faulty device. FixFlow records the complaint, suggests possible faults and an estimated repair cost and duration, helps staff assign a technician, tracks bench work and records the invoice and payment. Customers can sign in to check progress and message the shop.

## Pick a workspace

| Workspace | Open | Data and sign-in |
|---|---|---|
| Connected project | [Vite React entry point](<FixFlow UI Design/src/main.tsx>) and [Node API](server/index.mjs) | MySQL and password-based JWT sign-in. Start here for the academic walkthrough. |
| Next.js demo | [Next page router](frontend/src/app/page.tsx) | Separate synthetic MySQL database with a demo role picker. |
| Offline prototype | [Figma Make application](<FixFlow UI Design/src/App.tsx>) | Browser-local sample records and demo roles. Useful when MySQL is unavailable. |

On Windows, run [START_DEMO.bat](START_DEMO.bat) after starting the configured local MySQL instance. It verifies and fills the demo schemas and prints the URLs for both workspaces. [Startup guide](STARTUP_GUIDE.md)

## Read these files in order

1. [ConnectedWorkspace.tsx](<FixFlow UI Design/src/app/ConnectedWorkspace.tsx>) shows the login form, role navigation and how React sends requests.
2. [server/index.mjs](server/index.mjs) routes those requests. [JWT and passwords](server/authentication/jwt-and-passwords.mjs) shows why a user can sign in and what expires.
3. [repair-intake.mjs](server/services/repair-intake.mjs) creates a device and repair. [technician-allocation.mjs](server/services/technician-allocation.mjs) loads availability and workload before ranking.
4. [MySQL connection](server/config/mysql-connection.mjs), [SQL migrations](database/migrations/) and [demo data](database/demo-data/) show where records are stored and seeded.
5. [Prediction API](ai/prediction_api.py) receives symptoms. [Repair prediction model](ai/repair_prediction_model.py) learns from labeled examples and returns advice.

The stack uses React, Node.js, REST, MySQL, Python ML and JWT. The connected Expenses page also supports private Google Cloud Storage receipts when configured. The [technology guide](TECHNOLOGY_GUIDE.md) explains which implementation uses each technology. The [feature-to-code map](CODEBASE_GUIDE.md) gives the exact starting point for other modules.
