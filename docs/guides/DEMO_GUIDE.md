# FixFlow university demonstration

With the configured MySQL instance running, run `.\START_FIXFLOW.bat --demo` from the repository root. Open [the connected demo](http://127.0.0.1:4179/) and look for **Demo Mode** on the sign-in screen. The `fixflow_demo` database contains synthetic people, repairs, messages and payments. [Startup guide](./STARTUP_GUIDE.md)

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@fixflow.demo` | `FixFlow@123` |
| Technician | `technician@fixflow.demo` | `FixFlow@123` |
| Customer | `customer@fixflow.demo` | `FixFlow@123` |

The technician account is Dinuka Rathnayake. The customer is Nethmi Wijesinghe. Open one browser profile or private window per role if you want to keep all three views visible at once. Sign in again if a JWT expires after 15 minutes.

## Start on this workstation

Run the following commands in separate PowerShell terminals from the repository root. Keep the server terminals open. If the health checks already return ready, use the existing processes.

**1. MySQL**. The prepared instance uses port `13316` and a data directory under `server/.demo-runtime/mysql`. This was the MySQL 8.0.45 binary available on this workstation. If Windows has cleaned the temp cache, point `$demoMysql` at an installed MySQL 8 binary.

```powershell
$demoMysql = Join-Path $env:TEMP 'fixflow-codex-mysql-runtime/mysql-8.0.45-winx64/bin/mysqld.exe'
$demoData = Join-Path (Get-Location) 'server/.demo-runtime/mysql'
& $demoMysql --no-defaults "--datadir=$demoData" --bind-address=127.0.0.1 --port=13316 --mysqlx=OFF '--default-time-zone=+00:00' --console
```

**2. Python ML**. The seeded artifact is `ai/artifacts/demo-model.json`. Use `python` if it resolves to Python 3.10 or later. The full path below bypasses the Microsoft Store alias on this workstation.

```powershell
& 'C:/Users/Bishop/AppData/Local/Programs/Python/Python313/python.exe' -B -u ai/prediction_api.py ai/artifacts/demo-model.json
```

**3. Node.js API**. The prepared local configuration is `server/.env.demo`.

```powershell
npm.cmd --prefix server run demo:start
```

**4. React**.

```powershell
$env:VITE_FIXFLOW_API = 'http://127.0.0.1:4190'
npm.cmd --prefix 'frontend/connected' run dev -- --host 127.0.0.1 --port 4179 --strictPort
```

Use these checks before presenting.

```powershell
Invoke-RestMethod http://127.0.0.1:4190/api/health
Invoke-RestMethod http://127.0.0.1:4191/health
npm.cmd --prefix server run demo:check
```

The API health response includes `demoMode: True` and the database name. The Python response includes the model version and LKR currency. The connected reports use UTC for date filters. Starting with `--demo` adds missing synthetic daily activity.

## Seed and set up another machine

With Node.js 24, Python 3.10+ and a loopback MySQL 8 instance available, install the project dependencies and configure the dedicated schema. Skip configuration steps when using this workstation’s prepared database.

```powershell
npm.cmd --prefix server ci
Push-Location 'frontend/connected'
corepack.cmd pnpm@10.34.3 install --frozen-lockfile
Pop-Location
Copy-Item server/.env.demo.example server/.env.demo
```

In the MySQL client connected to the intended *local* server, use an administrative connection to create an empty database and scoped database user. Set a unique local database password in the SQL and in `server/.env.demo`.

```sql
CREATE DATABASE fixflow_demo CHARACTER SET utf8mb4;
CREATE USER 'fixflow_demo'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-unique-local-password';
GRANT ALL PRIVILEGES ON fixflow_demo.* TO 'fixflow_demo'@'127.0.0.1';
```

In `server/.env.demo`, set the actual MySQL port and a random JWT secret of at least 32 bytes. Node can generate a secret with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Set the MySQL connection’s trusted local `MYSQL_SERVER_PUBLIC_KEY_FILE` to the server data directory’s `public_key.pem` if using its RSA key for authentication. A verified TLS connection is also supported through `MYSQL_SSL_CA_FILE`. Run MySQL with a UTC default time zone. Set `FIXFLOW_DEMO_PYTHON` to the Python executable if it is unavailable on PATH.

```powershell
npm.cmd --prefix server run demo:seed
npm.cmd --prefix server run demo:check
```

The first seed claims an empty dedicated schema. Repeating it keeps the existing synthetic fixtures and records new fixture batches once. Use a separately configured demo schema for rehearsals that change records.

## Sample repair references

Paste a full reference into **Search repairs** or ask Copilot to track it. The customer account can see the first three examples in this table.

| Repair | Example | Reference |
| --- | --- | --- |
| Dell Inspiron 15 | Completed and paid | `dec0f100-0005-4000-8000-000000000001` |
| Dell Inspiron 15 | Completed with an unpaid invoice | `dec0f100-0005-4000-8000-000000000031` |
| Dell Inspiron 15 | Received and awaiting assignment | `dec0f100-0005-4000-8000-000000000061` |
| Acer Aspire A315 | Completed with a partial payment | `dec0f100-0005-4000-8000-000000000021` |
| Samsung Galaxy A54 | Diagnosing, with saved ML results and a support thread | `dec0f100-0005-4000-8000-000000000037` |
| Lenovo IdeaPad 3 | Testing, with a fitted SSD and quality check | `dec0f100-0005-4000-8000-000000000039` |
| Laptop | Awaiting quotation approval | `dec0f100-0005-4000-8000-000000000101` |
| Laptop | Awaiting a replacement part | `dec0f100-0005-4000-8000-000000000102` |
| Laptop | Passed checks and ready for collection | `dec0f100-0005-4000-8000-000000000103` |

On **Invoices**, search for the Dell reference or open the repair and scroll to **Parts and billing**. The first Dell repair has a paid invoice. The other completed Dell example has an unpaid invoice. Counter example **INV-00000001** is linked to **POS-00000001** and has a recorded simulated payment.

## Present administration and business operations

1. Sign in as administrator and start at **Dashboard**. Switch **Today**, **This Week**, **This Month**, and **This Year** in Revenue Analytics. **Reports** shows the profit-and-loss amounts and exports the plotted figures. **Today’s** numbers follow UTC.
2. Open **Inventory**. Search by barcode or SKU, choose **Batteries** or **Storage**, sort by price, or show only low stock. Use **Stock Adjustments** to see stock receipts, parts fitted to repairs, retail sales, and returns in the same ledger.
3. Open **POS**, press **F2**, and enter a seeded product SKU or barcode. Press Enter, select a simulated payment method, and complete the sale. Open **Sales** to print the receipt or initiate a simulated refund. **Invoices** opens the linked counter invoice. A full eligible return can return stock.
4. Open **Purchases → Suppliers** to show purchase history and the supplier balance. Back on **Purchase orders**, open a sent order and record a delivery. The delivery prompt takes one line per product in the form `product name=quantity`. Open the order number to record a supplier payment against its received balance.
5. Open **Expenses** to show Spending by category. A correction preserves the original and adds a reversal and replacement. Show **Reports** afterward. Purchase receipts increase inventory. They are included in profit calculations when the stock cost is recognized through a sale or invoiced repair.
6. Show **Quotations** and **Warranty**. The customer sees only documents tied to their account. An approved quotation converts after the repair is completed and its quoted parts total matches the fitted-parts ledger. Warranty expiry and claim state are shown separately.
7. Open **Team** to show skills, availability and workload. Use **Audit Log** to show the administrator actions written during the demonstration.

## Present the complete repair workflow

1. Sign in as the **customer**. Choose **Dell Inspiron 15 (live intake)** under **Registered device**. Use the complaint “Laptop not turning on. No charging light with a compatible charger.” Submit the request and copy its generated repair ID. Show the receipt notification.
2. Sign in as the **administrator** and search for the new repair ID. Click **Request diagnosis suggestion**. Point out the live fault suggestion, recommended checks, estimated LKR cost and estimated minutes. Show a seeded job’s **Saved diagnostic suggestions** to compare the two data sources.
3. In the assignment form, leave **Choose automatically** selected. Enter `75` minutes and `motherboard, power` as required skills. The clean demo assigns Dinuka Rathnayake. Optionally set an expected completion time and show it in the customer view.
4. Sign in as the **technician**. Open the newly assigned job. Move it to **diagnosing**, consume one **Dell Inspiron 15 DC-in jack**, and record the confirmed fault and bench notes. Advance to **repairing**, then **testing**. Record a passing quality check and mark the repair **completed**.
5. Send a support message such as “Your laptop passed testing and is ready for collection.” In the **customer** view, show the repair timeline, the message and the status notifications.
6. As **administrator**, reopen the completed repair. Issue the invoice with labour `400000` and discount `20000`, both in LKR cents. The jack costs `320000` cents and the invoice total is **Rs. 7,000**. Record a simulated cash payment of `250000` cents with a unique reference such as `SIM-LIVE-01`. The remaining balance is **Rs. 4,500**.
7. Return to the **customer** view and open the invoice. Show the outstanding balance and print preview. Use the seeded paid invoice to show a zero balance.
8. Close the repair as **administrator**. Show **Inventory and reporting**, change the period, look up `DEMO-DC-INSP15`, and export the CSV. The stage counts, stock movement, receipt and receivable now reflect the rehearsal. Open Copilot and request the business summary.

## Copilot and role-specific views

Open **FixFlow Copilot → History** to show saved synthetic conversations. Start **New chat** for live responses.

| Role | Prompts and expected behavior |
| --- | --- |
| Customer | “Track repair status [repair ID]”, “Show my repair history”, “When can I collect my device?”, “How much do I need to pay?” The response uses repairs owned by the signed-in customer, including deadlines and balances where recorded. |
| Customer | “My laptop is not turning on. What could be the problem?” Follow the device identity and symptom prompts for live model output. Start a new chat to return to repair tracking. |
| Technician | “Show my assigned repair jobs”, “What spare parts are available?”, “Show similar completed repairs for a laptop”, “What is my current workload?” Repair results stay within current assignments. Confirm the diagnosis and record a quality check in the job workspace. |
| Administrator | “Which products sold the most this month?”, “Which repairs are taking too long?”, “Which items need restocking?”, “Generate today’s business summary”, “Recommend the best technician for a motherboard repair”. The recommendation previews the same ranking used by the assignment form. |
| Any role | Sinhala `මගේ අලුත්වැඩියා තත්ත්වය` or Singlish `mage repair eka hadalada`. The translated repair-status response uses the same account scope. |

Use “repair guide laptop motherboard power” for approved knowledge excerpts. A customer asking for business revenue receives a permission message. Language detection and the translated prompts are rule-based. Typed Sinhala and Singlish were rehearsed. Voice dictation depends on browser and microphone support.

## How the system works

- **Frontend and backend.** React and Vite call a loopback Node.js REST API. MySQL 8 stores related records in InnoDB. Argon2id hashes passwords and a short-lived JWT identifies the caller. Every repair query checks ownership or assignment unless the caller is an administrator.
- **Python diagnosis.** The existing multinomial naïve Bayes model classifies symptoms, device category, brand and model. Within the predicted class, similar labeled examples provide weighted cost and duration estimates and bench recommendations. The training set uses synthetic examples. The same Python predictor generated the 55 labeled replays at seed time and serves new predictions over HTTP. The model can abstain when symptoms have no recognizable evidence. Technician review records the confirmed fault separately.
- **Smart allocation.** The server reads current assignments and counts their estimated minutes. Candidates need to be available, support the device category, match every required skill and have enough remaining capacity. The ranker minimizes projected utilization, then projected minutes, and breaks ties by technician ID. Assignment, workload evaluation and its audit trail are written together. Skills and capacity drive the choice, while past completions are displayed for context.
- **Payments and messages.** Payment forms record ledger entries and receipt references. Repairs and invoices create in-app notifications. Support threads use database messages. The demo API disables the optional Copilot provider and has no outbound notification delivery or payment gateway.

## Verification and troubleshooting

```powershell
npm.cmd --prefix server run demo:check
$env:FIXFLOW_TEST_MYSQL_DATABASE='fixflow_test_demo'
Push-Location server
node --env-file=.env.demo --test
Pop-Location
& 'C:/Users/Bishop/AppData/Local/Programs/Python/Python313/python.exe' -B -m unittest discover -s ai
npm.cmd --prefix 'frontend/connected' run typecheck
npm.cmd --prefix 'frontend/connected' test
$env:VITE_FIXFLOW_API = 'http://127.0.0.1:4190'
npm.cmd --prefix 'frontend/connected' run build
```

The MySQL integration test requires a separately created `fixflow_test_demo` schema and privileges on that schema. On this workstation it is available. To run the browser workflow, use a fresh seeded `fixflow_demo_rehearsal` database, start its API and Vite on separate ports with matching origins, then run from the repository root.

```powershell
$env:FIXFLOW_DEMO_BROWSER_TEST = 'isolated'
node tests/browser/browser-smoke.mjs http://127.0.0.1:4178/ --demo
node tests/browser/browser-smoke.mjs http://127.0.0.1:4178/ --audit-operations
```

| Symptom | Check |
| --- | --- |
| Local prototype role picker appears | Set `VITE_FIXFLOW_API` and restart Vite. Rebuild if using a production preview. |
| Sign-in fails or Demo Mode is missing | Check port `4190`, the API health response and `FRONTEND_ORIGIN` against the exact browser origin. The requested 11-character password is enabled for seeded accounts in Demo Mode. |
| MySQL rejects authentication | Confirm the local port, account grant and trusted RSA key or TLS configuration. |
| Live diagnosis is unavailable | Check Python health on `4191`, the artifact path and `ML_ORIGIN`. |
| Assignment fails | Use the clean demo’s skills and duration. Previous rehearsal assignments change workloads. |
| Completion is blocked | Move to **testing**, then record a passing quality check. |
| Today’s receipts are empty | Restart the demo using `START_DEMO.bat` to add sample activity for an empty reporting day. Existing dates and ledger entries are retained. |

## Existing workspace boundaries

Connected repairs support **received, diagnosing, repairing, testing, completed, collected, and cancelled**. Cancellation requires an administrator and a repair with no part consumption. All payment methods in the demo record simulated ledger entries. Refunds support a money-only adjustment and full stock restoration on an eligible full refund. Issued invoices and previous ledger entries are retained as financial history.

The connected business workspace operates as one branch with Administrator, Technician, and Customer accounts. The older Manager and Cashier prototype roles and its browser-local records have their own sign-in. A keyboard-wedge barcode scanner shares the manual POS input path. Camera scanning, QR generation, cloud image upload in the connected repair view, and additional branch workflows are outside the verified connected demo.

To show the existing prototype separately, start a second Vite instance with `$env:VITE_FIXFLOW_API = ''` and a different port. Its opening sample records and transactions are local to the browser. The prototype browser smoke test exercised sidebar routes for all five prototype roles, repair navigation, POS checkout and persistence, local diagnosis and customer tracking. Use the connected workspace for the MySQL-backed demonstration.
