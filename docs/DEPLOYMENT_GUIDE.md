# FixFlow — Deployment Guide (customer PC)

This guide installs FixFlow on a shop computer (Windows 10/11 or Linux/macOS) and
explains how to operate, back up and update it. No developer tools, no cloud
account and no database administrator are required.

---

## 1. What the customer receives

```
FixFlow-1.0.0/
├── FixFlow.bat              ← double-click to start (Windows)
├── Setup FixFlow.bat        ← first-time setup (also fixes a broken install)
├── Stop FixFlow.bat         ← stop the services
├── FixFlow.sh               ← same launcher for Linux / macOS
├── README-FIRST.txt         ← one-page quick start
├── backend/                 ← Node.js API (built, production dependencies only)
├── frontend/dist/           ← compiled React app
├── ai/                      ← Python AI service + trained ML models
├── database/                ← MySQL schema + starter/demo dataset
├── scripts/                 ← service manager and bundled database engine
├── wheels/                  ← offline Python packages (Windows build)
└── docs/                    ← this guide, customer guide (Sinhala), technical docs
```

The whole system runs on **one port** (`http://localhost:8080`): the API and the
React app are served by the same Node.js process, and the Python AI service runs
behind it on `127.0.0.1:8090`.

---

## 2. Requirements

| Component | Minimum | Notes |
|-----------|---------|-------|
| OS | Windows 10/11 64-bit, or any modern Linux/macOS | Windows is the tested shop-PC target |
| RAM | 4 GB | 8 GB is comfortable |
| Disk | 2 GB free | database + uploads grow slowly |
| Node.js | 18 LTS or newer | https://nodejs.org — "LTS" installer, default options |
| Python | 3.10 – 3.12 (**3.11** for a fully offline install) | https://python.org — tick **Add Python to PATH** |
| Database | *none required* | a bundled MySQL-compatible engine is used by default |
| Internet | only for installation | after setup the shop PC works offline |

`Setup FixFlow.bat` checks Node.js/Python, installs the Python packages (from the
bundled `wheels/` folder when present, otherwise from the internet), prepares the
database and creates a desktop shortcut.

> The bundled `wheels/` are built for **Windows x64 + Python 3.11**. On any other
> Python version the installer downloads the packages instead, so the PC needs
> internet access once. Everything (AI, database) works offline afterwards.

---

## 3. Installing (Windows)

1. Copy the release folder (or unzip `FixFlow-1.0.0-win64.zip`) to a permanent
   location, e.g. `C:\FixFlow`. **Do not** run it from a temporary folder or from
   inside the zip file.
2. Double-click **`Setup FixFlow.bat`** and wait for *“Setup finished”*.
   This takes 2–5 minutes the first time.
3. Double-click **`FixFlow`** (desktop shortcut) or `FixFlow.bat`.
   The browser opens `http://localhost:8080` automatically.
4. Sign in with `admin@fixflow.com` / `Demo@123`, then **change the password**
   (see §6).

Keep the black console window open while FixFlow is used — closing it stops the
services (the database keeps every record).

To start FixFlow automatically when the shop PC is switched on, add the
`FixFlow` shortcut to the startup folder: press `Win+R`, type `shell:startup`,
and copy the desktop shortcut into the folder that opens.

### Linux / macOS

```bash
cd FixFlow-1.0.0
./FixFlow.sh          # first run sets everything up, then starts
```

---

## 4. Daily operation

| Action | Windows | Linux / macOS |
|--------|---------|---------------|
| Start | Double-click **FixFlow** | `./FixFlow.sh` |
| Stop | **Stop FixFlow.bat** or close the console window | `Ctrl+C` |
| Check status | `node scripts\fixflow.mjs status` | `./FixFlow.sh status` |
| Logs | `.data\logs\api.log`, `ai.log`, `database.log` | `.data/logs/` |

The services are:

| Service | Port | Purpose |
|---------|------|---------|
| Web app + API | 8080 | the browser app and every REST endpoint |
| AI service | 8090 (localhost only) | fault diagnosis, cost and time estimation |
| Database | 3306 (localhost only) | MySQL protocol; data in `.data/duckdb` (bundled engine) |

Only port 8080 needs to be reachable — from this PC or, if the shop wants a
second computer to use the same data, from the local network (see §9).

---

## 5. Database modes

FixFlow speaks MySQL in all modes; `backend/.env` decides which server it uses.

| `DB_MODE` | Behaviour |
|-----------|-----------|
| `auto` *(default)* | uses a local MySQL 8 server if one is reachable on `DB_HOST:DB_PORT`, otherwise starts the bundled MySQL-compatible engine (mysql-mimic + DuckDB) |
| `external` | always uses the MySQL server configured in `.env` (schema is created automatically) |
| `embedded` | always uses the bundled engine; all data lives in `.data/duckdb/fixflow.duckdb` |

To use a real MySQL 8 server (recommended if the shop already has one):

```bat
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS fixflow_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p -e "CREATE USER IF NOT EXISTS 'fixflow'@'localhost' IDENTIFIED BY 'strong-db-password'; GRANT ALL ON fixflow_demo.* TO 'fixflow'@'localhost';"
```

Then set in `backend/.env`:

```
DB_MODE=external
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=fixflow
DB_PASSWORD=strong-db-password
DB_NAME=fixflow_demo
```

Migrations are additive only (`CREATE TABLE IF NOT EXISTS`) — starting FixFlow
never drops or rewrites existing tables.

---

## 6. Security checklist (do this on the customer PC)

1. **Change the demo passwords.** Every demo account uses `Demo@123`.

   ```bat
   node scripts\fixflow.mjs set-password admin@fixflow.com "Your-Strong-Password"
   node scripts\fixflow.mjs set-password manager@fixflow.com "Another-Strong-Password"
   ```

   `set-password` writes a bcrypt hash and removes the demo password from the
   user record. Repeat for every account the shop will actually use.

2. **Deactivate accounts you do not need** (Staff screen) — technicians,
   cashiers and customer portal logins are ordinary users with roles.

3. **Keep `backend/.env` private.** It holds the JWT signing key
   (`TOKEN_SECRET`), generated uniquely on first run. Changing it signs everybody
   out (that is the emergency “log out all devices” action).

4. **Business data requires sign-in.** `GET /api/state` and every write endpoint
   reject anonymous requests (`REQUIRE_AUTH=true`). Do not set it to `false`
   outside automated tests.

5. **Windows Firewall** only needs an inbound rule for TCP 8080 if other PCs in
   the shop connect to this one. Ports 3306 and 8090 stay on localhost.

---

## 7. Backups and restore

Backups are a complete JSON export of every table — human-readable, and portable
between the bundled engine and a real MySQL server.

```bat
node scripts\fixflow.mjs backup                 :: → backups\fixflow-backup-<timestamp>.json
node scripts\fixflow.mjs backup my-shop.json    :: → backups\my-shop.json
node scripts\fixflow.mjs restore backups\fixflow-backup-2026-01-31T09-00-00-000Z.json
```

* `restore` is **upsert-only**: rows in the backup are inserted or updated, rows
  that exist only in the live database are kept.
* Keep one backup per week on a USB drive or cloud folder (Settings → backup
  reminder). The file contains customer data — treat it as confidential.
* Uploaded files live in `storage/uploads/`; copy that folder together with the
  backup if the shop attaches photos or documents.

Copying `.data/duckdb/fixflow.duckdb` while FixFlow is stopped is also a valid
full backup of the bundled engine.

---

## 8. Starting clean (removing the demo records)

A new installation includes a demonstration dataset so every screen has content.
To hand the system to the shop with **no** demo customers, repairs or sales:

```bat
node scripts\fixflow.mjs reset --yes
```

This deletes business records (customers, devices, repairs, inventory, sales,
invoices, expenses, …) and restarts numbering at 1. It keeps the user accounts,
the branch list and the business settings (shop name, tax, receipt footer), and
the seeder will not re-insert demo rows afterwards.

Then edit **Settings** to put the shop's own name, address, phone, tax rate and
receipt footer in place.

---

## 9. Using FixFlow from a second computer (optional)

1. On the shop PC, allow inbound TCP 8080 in Windows Firewall
   (Windows Security → Firewall → Advanced settings → Inbound rules → New rule).
2. Find the PC's address: `ipconfig` → *IPv4 Address*, e.g. `192.168.1.20`.
3. On the second computer, open `http://192.168.1.20:8080`.

Do **not** expose port 8080 to the internet without a reverse proxy that adds
HTTPS and authentication in front of it.

---

## 10. Updating FixFlow

1. Take a backup (`node scripts\fixflow.mjs backup`).
2. Stop FixFlow.
3. Unzip the new release next to the old one and copy **`backend/.env`** and the
   **`.data`** folder (plus `storage/uploads`) into the new folder.
4. Run `Setup FixFlow.bat` once, then start FixFlow. Migrations add any new
   tables automatically; nothing is deleted.

---

## 11. Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `[ERROR] Node.js was not found` | Install the LTS from nodejs.org, then reopen the window (PATH refresh). |
| Browser shows “Cannot reach the FixFlow backend” | The console window was closed, or port 8080 is taken. Run `node scripts\fixflow.mjs status`, then start again. |
| Port 8080 already in use | Another program uses it. Set `APP_PORT=8081` in `backend/.env` and start again. |
| AI buttons show an error | The AI service is not running (Python missing or 8090 busy). Run `Setup FixFlow.bat`; the rest of the system keeps working without AI. |
| `MySQL is not reachable` | `DB_MODE=external` but no server is running — start MySQL, or set `DB_MODE=auto`. |
| Setup fails at “installing Python packages” | No internet and no `wheels/` folder. Copy the Windows release (which includes `wheels/`) or connect to the internet once. |
| Data looks wrong after a crash | Restore the last backup (§7). The DuckDB file is crash-safe, but a backup is always the fastest route. |
| Everything is broken | Run `Setup FixFlow.bat` — it repairs the environment without touching data. |

Server logs for a support call: `.data/logs/api.log`, `.data/logs/ai.log`,
`.data/logs/database.log`.

---

## 12. Verifying an installation (technician)

```bash
node scripts/fixflow.mjs status          # all three services "running"
node tests/backend/apiSmokeTest.cjs      # 12 API checks (health, JWT, auth gates, AI)
node tests/e2e/productionSmokeTest.cjs   # browser flow (needs a Chromium-capable machine)
```

`GET http://localhost:8080/api/health` reports the database and AI status as JSON.
