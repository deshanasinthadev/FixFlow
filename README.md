# FixFlow — AI-Powered Repair Management System

FixFlow is a repair-shop management system built for a BSc (Hons) Software Engineering
project at CINEC Campus. It manages the complete repair-shop workflow: repair jobs,
inventory, point-of-sale, billing, purchasing, warranties, a customer portal and
AI-assisted fault diagnosis with cost/time estimation.

**New here? Read [START_HERE.md](./START_HERE.md) first.**

## Technology Stack (per the academic proposal)

| Layer | Technology | Where it lives |
|-------|-----------|----------------|
| Frontend | **React.js** (React 19 + TypeScript + Vite + Tailwind CSS) | [`frontend/`](./frontend) |
| Backend | **Node.js** (Express + TypeScript) | [`backend/`](./backend) |
| Database | **MySQL** (database `fixflow_demo`) | [`database/`](./database) |
| AI / ML | **Python ML** (scikit-learn Random Forest models) | [`ai/`](./ai) |
| Communication | **REST API** (`/api/*` JSON endpoints) | [`backend/src/routes/`](./backend/src/routes) |
| Authentication | **JWT** (HS256) + bcrypt password hashing | [`backend/src/authentication/`](./backend/src/authentication) |
| File storage | Cloud storage adapter (S3-compatible) | [`backend/src/services/fileStorageService.ts`](./backend/src/services/fileStorageService.ts) |
| Architecture | **Three-layer** (Presentation → Business → Data) | [docs/architecture/SYSTEM_ARCHITECTURE.md](./docs/architecture/SYSTEM_ARCHITECTURE.md) |
| UI/UX prototyping | **Figma** | [`frontend/.figma/`](./frontend/.figma) (design-time tooling) |

## Quick Start

### On a shop / customer PC (production, one port)

**Windows:** double-click **`Setup FixFlow.bat`** once, then **`FixFlow.bat`**
(or the desktop shortcut it creates).

**Linux / macOS:**

```bash
./FixFlow.sh
```

The browser opens **http://localhost:8080** — the API and the built React app are
served together, and the database engine is bundled (a local MySQL 8 server is
used automatically when one is running). Installation, MySQL mode, backups,
networking and troubleshooting: [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md).
Customer guide in Sinhala: [docs/CUSTOMER_GUIDE_SI.md](./docs/CUSTOMER_GUIDE_SI.md).

Building the hand-over package (folder + zip for Windows, with offline Python
packages):

```bash
node scripts/package-release.mjs          # → release/FixFlow-1.0.0[-win64].zip
```

### For development (hot reload, three services)

```bat
START_DEMO.bat
```

```bash
./start_demo.sh
```

Then open **http://localhost:8443** (Vite dev server → API on 5174 → MySQL).
See [docs/STARTUP_GUIDE.md](./docs/STARTUP_GUIDE.md).

**Demo accounts** — password for all: `Demo@123`

| Role | Email |
|------|-------|
| Admin (all branches) | `admin@fixflow.com` |
| Manager (Colombo / Kandy) | `manager@fixflow.com` / `manager2@fixflow.com` |
| Technicians | `technician@fixflow.com`, `technician2@fixflow.com`, `technician3@fixflow.com` |
| Cashier | `cashier@fixflow.com` |
| Customer portal | `customer1@fixflow.com` … `customer12@fixflow.com` |

## Repository Map

```
frontend/   React.js UI — pages, components, business rules, API client
backend/    Node.js REST API — routes, authentication, database access, AI proxy
database/   MySQL schema (schema.sql) and demo data (seedDemoData.ts + SQL snapshot)
ai/         Python AI service — rule engine + ML models (training, models, predictions)
tests/      Automated tests — browser e2e, backend API, database integrity, AI/ML
scripts/    Service manager (fixflow.mjs), release packager, bundled database engine
docs/       All guides: deployment, customer guide (Sinhala), architecture, AI, viva
FixFlow.bat / FixFlow.sh / Setup FixFlow.bat / Stop FixFlow.bat   Customer launchers
```

Detailed folder-by-folder explanation: [PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md).
Feature-by-feature code map: [CODEBASE_GUIDE.md](./CODEBASE_GUIDE.md).

## Documentation

| Document | What it answers |
|----------|----------------|
| [START_HERE.md](./START_HERE.md) | What is FixFlow and how does it work? |
| [PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md) | Where is every file and folder? |
| [CODEBASE_GUIDE.md](./CODEBASE_GUIDE.md) | Where is each feature implemented? |
| [TECHNOLOGY_GUIDE.md](./TECHNOLOGY_GUIDE.md) | Why each technology, in simple terms |
| [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) | Install and run FixFlow on a shop PC, MySQL mode, backups, troubleshooting |
| [docs/CUSTOMER_GUIDE_SI.md](./docs/CUSTOMER_GUIDE_SI.md) | සිංහල customer guide — install, login, daily use, backup |
| [docs/STARTUP_GUIDE.md](./docs/STARTUP_GUIDE.md) | How to run everything (development) |
| [docs/architecture/SYSTEM_ARCHITECTURE.md](./docs/architecture/SYSTEM_ARCHITECTURE.md) | Three-layer architecture + diagrams |
| [docs/diagrams/SYSTEM_FLOWS.md](./docs/diagrams/SYSTEM_FLOWS.md) | Step-by-step execution flows |
| [docs/DATABASE_GUIDE.md](./docs/DATABASE_GUIDE.md) | MySQL schema, tables, demo data |
| [docs/AI_IMPLEMENTATION_GUIDE.md](./docs/AI_IMPLEMENTATION_GUIDE.md) | ML workflow, models, predictions |
| [docs/TECHNOLOGY_COMPLIANCE_REPORT.md](./docs/TECHNOLOGY_COMPLIANCE_REPORT.md) | Proposal compliance matrix |
| [docs/FILE_MIGRATION_MAP.md](./docs/FILE_MIGRATION_MAP.md) | Old → new file paths |
| [docs/SIMPLE_PROJECT_EXPLANATION.md](./docs/SIMPLE_PROJECT_EXPLANATION.md) | Presentation & viva preparation |
| [docs/REGRESSION_TEST_REPORT.md](./docs/REGRESSION_TEST_REPORT.md) | Test results after restructuring |

## Data Safety

- Migrations only **create missing tables** — there are no destructive migrations.
- The demo seeder is **idempotent** — running it twice inserts nothing, and it never
  deletes or overwrites existing rows.
- Application records live in MySQL and survive restarts of the frontend, backend
  and database. See [docs/DATABASE_GUIDE.md](./docs/DATABASE_GUIDE.md).
