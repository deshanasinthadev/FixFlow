# Start here | මෙතැනින් පටන් ගන්න

The connected React/Vite app is the main FixFlow demo. Simple flow eka: **React frontend → Node REST API → MySQL**; AI predictions go to the Python service.

## Find the important parts

| What you need | Open |
|---|---|
| Connected React frontend | [`frontend/connected/`](frontend/connected/) |
| Node backend / REST API | [`server/`](server/) and [`server/index.mjs`](server/index.mjs) |
| MySQL connection | [`server/config/mysql-connection.mjs`](server/config/mysql-connection.mjs) |
| SQL schema and migrations | [`database/migrations/`](database/migrations/) |
| Demo data and connected seeder | [`database/demo-data/`](database/demo-data/) and [`server/demo-seed.mjs`](server/demo-seed.mjs) |
| Python ML training | [`ai/train_demo_model.py`](ai/train_demo_model.py) |
| Fault, cost and time prediction | [`ai/repair_prediction_model.py`](ai/repair_prediction_model.py) |
| Smart technician allocation | [`server/services/technician-allocation.mjs`](server/services/technician-allocation.mjs) |
| AI chatbot | [`server/services/copilot.mjs`](server/services/copilot.mjs) |
| JWT authentication | [`server/authentication/jwt-and-passwords.mjs`](server/authentication/jwt-and-passwords.mjs) |

`frontend/` also contains a separate Next.js demo. It is not the connected Vite frontend and uses its own `fixflow_demo_next` MySQL database and seeder. The offline prototype is part of `frontend/connected/`; it uses browser IndexedDB instead of the API.

## Run FixFlow on Windows

Start the configured local MySQL service, then run this one command from the project root:

```powershell
.\START_DEMO.bat
```

The launcher checks the database connections and required ports, then starts the connected React app, Node API, Python predictor and the separate Next.js demo. It fills only missing demo data; it does not reset or replace database records. Use the connected URL printed by the launcher for the primary project.

Sinhala-English: `START_DEMO.bat` run karama app services start wenawa. MySQL service eka kalin run wenna one. Data MySQL walama save wenawa, browser eka close karath database records delete wenne naha.

For folder details, see the [project structure](docs/architecture/PROJECT_STRUCTURE.md). For setup or individual services, see the [startup guide](docs/guides/STARTUP_GUIDE.md).
