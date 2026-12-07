# Installation and user guide

> Earlier project notes. [Current startup guide](./STARTUP_GUIDE.md).

## Local workspace

Use Node 24 on Windows and run the following from the app directory. Leave `VITE_FIXFLOW_API` unset for sample-data workflows.

```powershell
Set-Location 'frontend/connected'
corepack.cmd pnpm@10.34.3 install --frozen-lockfile
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4179
```

Choose a demo role on the login screen. A technician can set capacity, skills and availability under Profile. An administrator or manager can open a repair and ask FixFlow to assign a technician, or choose one manually.

## Connected workspace

Provide a dedicated MySQL test schema and an account allowed to run the additive schema setup. From the repository root:

```powershell
Set-Location server
npm.cmd ci --ignore-scripts
Copy-Item .env.example .env
# Set MYSQL_* and a unique JWT_SECRET in .env before starting.
node --env-file=.env index.mjs
```

For staff provisioning, set `FIXFLOW_STAFF_EMAIL`, `FIXFLOW_STAFF_NAME`, `FIXFLOW_STAFF_PASSWORD` and `FIXFLOW_STAFF_ROLE` in the environment of a separate local process and run `node --env-file=.env provision.mjs`. Remove those environment variables after provisioning. Customer registration is available in the connected UI.

In the app directory in a new terminal, set `$env:VITE_FIXFLOW_API = 'http://127.0.0.1:4190'` before building or running Vite. Set `FRONTEND_ORIGIN` to the exact browser origin. Sign in, submit a repair, select it to follow the timeline, and open the conversation. Staff can update authorized jobs, record parts and attach quality checks. Administrators can issue the invoice after completion and record payment references. Close the selected repair to access inventory and summary reports.

Run `npm.cmd test` in `server` for unit tests. To enable the HTTP/MySQL workflow, set `FIXFLOW_TEST_MYSQL_DATABASE` to a pre-created isolated schema named `fixflow_test` or `fixflow_test_<suffix>`. Supply the MySQL connection settings in the environment of that test process. The workflow creates fresh test records each run. It does not delete data.

## Python service

From the repository root using Python 3.10 or later:

```powershell
New-Item -ItemType Directory -Force ai/artifacts | Out-Null
python ai/repair_prediction_model.py ai/data/labeled-repairs.csv ai/artifacts/model.json --source "Authorized repair records" --currency LKR
python ai/prediction_api.py ai/artifacts/model.json
python -B -m unittest discover -s ai
```

Set `ML_ORIGIN=http://127.0.0.1:4191` in the Node environment and restart the API. No dataset or credentials are included.
