# Startup guide

Run these commands from the repository root in PowerShell. This project was verified with Node 24.19, MySQL 8.0.45, Python 3.13, and Chrome. Start the local MySQL instance before starting either MySQL workspace.

## Start both populated demos on Windows

With the dependencies installed, prepared MySQL schemas running, and the two sample environment files configured, run the Windows launcher from the repository root.

~~~powershell
./START_DEMO.bat
~~~

Keep its window open. It checks the configured MySQL databases, starts Python, runs both additive seeders, and starts both React applications. Open the URLs printed by that window. With the standard local settings, use [the connected demo](http://127.0.0.1:4179/) or [the Next.js demo](http://127.0.0.1:3001/). Port 3001 avoids another development process using port 3000 on this workstation. Press Ctrl+C in the launch window to stop the demo application processes. MySQL uses its existing data directory.

## 1. Install dependencies

~~~powershell
npm.cmd --prefix server ci
npm.cmd --prefix frontend ci
Push-Location 'frontend/connected'
corepack.cmd pnpm@10.34.3 install --frozen-lockfile
Pop-Location
~~~

The predictor uses Python's standard library. On Windows `py` selects the installed Python interpreter. Use Python 3.10 or newer. Keep per-app settings in [server/.env.example](../../server/.env.example), [server/.env.demo.example](../../server/.env.demo.example) and [frontend/.env.example](../../frontend/.env.example) by copying the relevant example to its local filename and editing that copy. Keep credentials in the local copies.

## 2. Start the connected workspace

For a new synthetic demo, create a dedicated empty local MySQL schema named `fixflow_demo` and grant its local demo account access. Copy `server/.env.demo.example` to `server/.env.demo` if that file is absent. Configure the local database account, a JWT secret of at least 32 bytes, and the Python executable if needed. For a prepared demo, keep the existing environment and schema. [MySQL startup on this workstation](./DEMO_GUIDE.md#start-on-this-workstation)

~~~powershell
npm.cmd --prefix server run demo:check
~~~

Run `npm.cmd --prefix server run demo:seed` with Python running and the connected Node API stopped. The command checks migrations, adds any pending fixture batch and gives the current reporting day a simulated sale or expense if missing. The [database guide](../database/DATABASE_GUIDE.md) explains the safeguards and schema roles.

If the synthetic model artifact is absent, generate it without touching MySQL.

~~~powershell
$env:FIXFLOW_DEMO_PYTHON = 'py'
node scripts/setup/train-demo-model.mjs
~~~

Open separate terminals and run one command in each.

~~~powershell
./scripts/startup/start-fixflow.ps1 Predictor
./scripts/startup/start-fixflow.ps1 ConnectedApi
./scripts/startup/start-fixflow.ps1 ConnectedFrontend
~~~

Open [the connected workspace](http://127.0.0.1:4179/). The frontend origin in the Node configuration must match that URL. The demo sign-in details are in the existing [demo guide](./DEMO_GUIDE.md). With your own test or application schema, use `server/.env` and start `ConnectedApi -ServerEnvFile .env`. Provision staff with `node --env-file=.env provision.mjs` from `server/` using the four `FIXFLOW_STAFF_*` variables described in [the installation guide](./INSTALLATION_GUIDE.md). Customers can register from the login screen.

To use a built connected app, set `VITE_FIXFLOW_API` before running `npm.cmd --prefix 'frontend/connected' run build`, then preview on the origin configured by Node.

### Optional expense receipts

Set `FIXFLOW_STORAGE_BUCKET` in the connected API environment to a private Google Cloud Storage bucket. Give the API's Google identity permission to create, read and remove objects in that bucket, and supply its Application Default Credentials. Restart Node and reload the Expenses page. Choose a PDF, PNG or JPEG up to 2 MB for an expense. The same row provides the authenticated download. [Google Cloud authentication documentation](https://docs.cloud.google.com/storage/docs/authentication)

## 3. Start the Next.js demo

The Next demo expects the local `fixflow_demo_next` schema, `fixflow_next_demo` database user, and server public key path configured in `frontend/.env.local`. These are separate from the connected database. On a fresh schema, start Python before `npm.cmd --prefix frontend run demo:seed`. For an existing schema, use `npm.cmd --prefix frontend run demo:check` for a read-only ledger check. Next.js development runs on loopback.

~~~powershell
./scripts/startup/start-fixflow.ps1 NextDemo
~~~

The standalone npm command uses port 3000. From the Windows launcher, open [the Next.js demo on port 3001](http://127.0.0.1:3001/). For the production build and local server, run `npm.cmd --prefix frontend run build` and `npm.cmd --prefix frontend run start` on a free port. The production build needs the Next database settings and readable public key.

## 4. Start the offline prototype

Leave `VITE_FIXFLOW_API` unset in the terminal and local Vite environment, then run the prototype command.

~~~powershell
./scripts/startup/start-fixflow.ps1 Prototype
~~~

Open [the offline prototype](http://127.0.0.1:4178/). It seeds sample data in the current browser profile. Keep that profile to retain its local edits.
