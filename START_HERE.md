# START HERE — Welcome to FixFlow

This is the first file to read if you are new to this project.

## What is FixFlow?

FixFlow is a **repair-shop management system**. A shop that repairs phones, laptops and
other devices can use FixFlow to:

- register **customers** and their **devices**
- accept **repair jobs** (complaints, inspections, estimates, approvals)
- diagnose faults with **AI help** (likely cause, repair cost estimate, repair time estimate)
- manage **inventory** (products, stock levels, stock movements, suppliers, purchasing)
- sell items at the **POS** (point of sale) and issue **invoices** and **payments**
- handle **returns/refunds**, **warranties** and **warranty claims**
- show **reports** (revenue, profit & loss, inventory value)
- let customers track their repairs through a **customer portal**
- record everything safely in a **MySQL database**

## What problem does it solve?

Small repair shops usually track jobs in notebooks or spreadsheets. Records get lost,
stock levels go wrong, and nobody knows the real profit. FixFlow keeps **one shared,
persistent database** for the whole shop, with different dashboards for the admin,
managers, technicians, cashiers and customers.

## How the complete system works (big picture)

```
[ Browser — React.js frontend ]  ← what the user sees and clicks
        |  REST API calls (JSON over HTTP)
        v
[ Node.js backend — Express ]    ← login/JWT, business workflows, validation
        |  SQL queries              and proxying to the AI service
        v
[ MySQL database ]               ← all persistent records (fixflow_demo)

[ Python AI service ]            ← fault diagnosis rules + ML models
   ^                             (fault class, cost estimate, time estimate)
   |  REST (called by the Node.js backend)
```

1. The user opens the **frontend** (React) at http://localhost:8443.
2. The frontend calls the **backend REST API** (Node.js) at `/api/...`.
3. The backend checks the **JWT token**, applies business rules, and reads/writes **MySQL**.
4. For AI features, the backend calls the **Python AI service**, which runs the
   rule engine and the trained **machine-learning models**, and returns predictions.

## Where is everything?

| I want to find… | Go to |
|-----------------|-------|
| The React frontend | [`frontend/`](./frontend) |
| One specific page (e.g. Inventory) | [`frontend/src/pages/InventoryPage.tsx`](./frontend/src/pages/InventoryPage.tsx) |
| The Node.js backend | [`backend/`](./backend) |
| REST API endpoints | [`backend/src/routes/`](./backend/src/routes) |
| Login / JWT authentication | [`backend/src/authentication/authService.ts`](./backend/src/authentication/authService.ts) |
| MySQL database connection | [`backend/src/database/connection.ts`](./backend/src/database/connection.ts) |
| SQL schema (CREATE TABLE) | [`database/schema/schema.sql`](./database/schema/schema.sql) |
| Demo data | [`database/demo-data/seedDemoData.ts`](./database/demo-data/seedDemoData.ts) |
| Python AI code | [`ai/`](./ai) |
| Machine-learning training | [`ai/training/`](./ai/training) |
| Trained ML models | [`ai/models/`](./ai/models) |
| ML predictions (fault/cost/time) | [`ai/fault_prediction.py`](./ai/fault_prediction.py), [`ai/cost_prediction.py`](./ai/cost_prediction.py), [`ai/time_prediction.py`](./ai/time_prediction.py) |
| Technician allocation | [`frontend/src/services/repairService.ts`](./frontend/src/services/repairService.ts) → `repairTechnicianSuggestions()` |
| Business calculations | [`frontend/src/domain/calculations.ts`](./frontend/src/domain/calculations.ts) |
| Tests | [`tests/`](./tests) |
| How to run everything | [`docs/STARTUP_GUIDE.md`](./docs/STARTUP_GUIDE.md) |

## How to run the system

### Shop PC / customer installation (single port)

1. Install **Node.js 18+** and **Python 3.10+** (no MySQL installation required —
   FixFlow uses a local MySQL 8 server when one exists, otherwise its bundled
   MySQL-compatible engine).
2. Double-click **`Setup FixFlow.bat`** once (Windows) or run **`./FixFlow.sh`**
   (Linux/macOS) — this prepares everything.
3. Double-click **`FixFlow.bat`** and open **http://localhost:8080**.
   Log in with `admin@fixflow.com` / `Demo@123` and change the password.

Full customer documentation: [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md)
and [`docs/CUSTOMER_GUIDE_SI.md`](./docs/CUSTOMER_GUIDE_SI.md) (Sinhala).

### Development (hot reload)

1. Install **Node.js 18+**, **Python 3.11+** and **MySQL 8**.
2. Double-click **`START_DEMO.bat`** (Windows) or run **`./start_demo.sh`** (Linux/macOS).
3. Open **http://localhost:8443** and log in with `admin@fixflow.com` / `Demo@123`.

Step-by-step instructions and troubleshooting: [`docs/STARTUP_GUIDE.md`](./docs/STARTUP_GUIDE.md).

## Which files should I study first?

In this order:

1. This file (the big picture)
2. [`docs/architecture/SYSTEM_ARCHITECTURE.md`](./docs/architecture/SYSTEM_ARCHITECTURE.md) — the three layers
3. [`frontend/src/domain/types.ts`](./frontend/src/domain/types.ts) — the data model (Customer, RepairJob, Sale…)
4. [`frontend/src/pages/LoginPage.tsx`](./frontend/src/pages/LoginPage.tsx) + [`backend/src/authentication/authService.ts`](./backend/src/authentication/authService.ts) — authentication
5. [`frontend/src/pages/RepairIntakePage.tsx`](./frontend/src/pages/RepairIntakePage.tsx) + [`frontend/src/services/repairService.ts`](./frontend/src/services/repairService.ts) — the core repair workflow
6. [`backend/src/routes/stateRoutes.ts`](./backend/src/routes/stateRoutes.ts) + [`backend/src/database/stateSyncService.ts`](./backend/src/database/stateSyncService.ts) — how data reaches MySQL
7. [`ai/app.py`](./ai/app.py) + [`ai/training/`](./ai/training) — the AI/ML workflow

Then explore any feature using the feature map in
[`CODEBASE_GUIDE.md`](./CODEBASE_GUIDE.md).
