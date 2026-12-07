# Startup guide

Run these commands from the repository root in PowerShell. This project was verified with Node 24.19, MySQL 8.0.45, Python 3.13, and Chrome. Start the local MySQL instance before starting either MySQL workspace.

## Start the connected demo on Windows

With the dependencies installed, MySQL running, and `server/.env.demo` configured, run the Windows launcher from the repository root.

~~~powershell
.\START_FIXFLOW.bat --demo
~~~

Keep the window open and use [the connected demo](http://127.0.0.1:4179/). The launcher checks MySQL, starts Python, verifies or applies demo fixtures, and starts Node and Vite. Run it without `--demo` to check existing fixtures and start without adding demo records. A second invocation recognizes the matching running stack. For an occupied port, the launcher reports the conflict and exits. Press Ctrl+C in the original window to stop FixFlow. The older `START_DEMO.bat` command opens the same connected demo with seeding enabled.

## 1. Install dependencies

~~~powershell
npm.cmd --prefix server ci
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

### Optional cloud attachments

Set `FIXFLOW_STORAGE_BUCKET` in the connected API environment to a private Google Cloud Storage bucket and supply Application Default Credentials for an identity authorized to create, read and remove objects. Restart Node. Expenses accept PDF, PNG and JPEG receipts. Repair details accept PNG and JPEG device photos. Each file has a 2 MB limit and an authenticated download. [Google Cloud authentication documentation](https://docs.cloud.google.com/storage/docs/authentication)

## 3. Start the Next.js demo

The Next demo expects the local `fixflow_demo_next` schema, `fixflow_next_demo` database user, and server public key path configured in `frontend/.env.local`. These are separate from the connected database. On a fresh schema, start Python before `npm.cmd --prefix frontend run demo:seed`. For an existing schema, use `npm.cmd --prefix frontend run demo:check` for a read-only ledger check. Next.js development runs on loopback.

~~~powershell
./scripts/startup/start-fixflow.ps1 NextDemo
~~~

Run `npm.cmd --prefix frontend ci` to install the separate Next workspace dependencies. The standalone command uses [port 3000](http://127.0.0.1:3000/). For a production build, run `npm.cmd --prefix frontend run build` and `npm.cmd --prefix frontend run start`. The build needs the Next database settings and readable public key.

## 4. Start the offline prototype

Leave `VITE_FIXFLOW_API` unset in the terminal and local Vite environment, then run the prototype command.

~~~powershell
./scripts/startup/start-fixflow.ps1 Prototype
~~~

Open [the offline prototype](http://127.0.0.1:4178/). It seeds sample data in the current browser profile. Keep that profile to retain its local edits.
