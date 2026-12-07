# FixFlow

**Smart Repairs. Seamless Business.** FixFlow is the AI-Powered Smart Workflow Enabled Repair Management System for the BSc (Hons) Software Engineering project at CINEC Campus. It covers repair intake, technician allocation, inventory, sales, billing and AI-assisted diagnosis.

**Start with [START_HERE.md](START_HERE.md).** It points to the connected React frontend, Node API, MySQL files, Python AI and one Windows startup command.

- [Project structure](docs/architecture/PROJECT_STRUCTURE.md)
- [Feature-to-code map](docs/architecture/CODEBASE_GUIDE.md)
- [Startup guide](docs/guides/STARTUP_GUIDE.md)
- [Technology compliance](docs/architecture/TECHNOLOGY_COMPLIANCE_REPORT.md)
- [Regression test report](docs/testing/REGRESSION_TEST_REPORT.md)

The connected workspace uses React, Vite, a Node.js REST API, JWT authentication, MySQL 8 and a Python prediction service. Google Cloud Storage supports repair photos and expense receipts when configured. The frontend carries the original Figma Make configuration.

Install Node.js 24, Python 3.10+, and MySQL 8. Follow the [startup guide](docs/guides/STARTUP_GUIDE.md) to install dependencies and configure the local demo schema. With MySQL running, start from PowerShell in the repository root.

```powershell
.\START_FIXFLOW.bat --demo
```

Open [the connected workspace](http://127.0.0.1:4179/) and use the [demo accounts](docs/guides/DEMO_GUIDE.md). The separate Next.js demo and the offline prototype have their own startup commands in the guide.
