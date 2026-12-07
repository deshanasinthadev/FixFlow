# Start here | මෙතැනින් පටන් ගන්න

The connected React/Vite app is the main FixFlow demo. React frontend eka Node REST API ekata connect wenawa. API eka data MySQL walata save karanawa. Python service eka fault, cost saha time predictions denawa.

## Find the important parts

| What you need | Open |
|---|---|
| Connected React frontend | [`frontend/connected/`](frontend/connected/) |
| Node backend / REST API | [`server/`](server/) and [`server/index.mjs`](server/index.mjs) |
| MySQL connection | [`server/config/mysql-connection.mjs`](server/config/mysql-connection.mjs) |
| SQL schema and migrations | [`database/migrations/`](database/migrations/) |
| Demo data and connected seeder | [`database/demo-data/`](database/demo-data/) and [`server/demo-seed.mjs`](server/demo-seed.mjs) |
| Python ML training | [`ai/train_demo_model.py`](ai/train_demo_model.py) |
| Synthetic training examples | [`database/demo-data/demo-catalog.mjs`](database/demo-data/demo-catalog.mjs) |
| Generated trained model | [`ai/artifacts/demo-model.json`](ai/artifacts/demo-model.json), created by [the model training command](scripts/setup/train-demo-model.mjs) |
| Fault, cost and time prediction | [`ai/repair_prediction_model.py`](ai/repair_prediction_model.py) |
| Prediction API | [`ai/prediction_api.py`](ai/prediction_api.py) |
| Smart technician allocation | [`server/services/technician-allocation.mjs`](server/services/technician-allocation.mjs) |
| AI chatbot | [`server/services/copilot.mjs`](server/services/copilot.mjs) |
| JWT authentication | [`server/authentication/jwt-and-passwords.mjs`](server/authentication/jwt-and-passwords.mjs) |

`frontend/` also contains a separate Next.js demo. It is not the connected Vite frontend and uses its own `fixflow_demo_next` MySQL database and seeder. The offline prototype is part of `frontend/connected/`; it uses browser IndexedDB instead of the API.

## Run FixFlow on Windows

Start the configured local MySQL service, then run this one command from the project root:

```powershell
.\START_FIXFLOW.bat --demo
```

The launcher checks MySQL and the required ports, then starts Python, Node and the connected React app. The `--demo` option adds missing synthetic fixture batches. Run `START_FIXFLOW.bat` by itself to check an already-seeded database and start the application. Open the connected URL printed by the launcher.

MySQL service eka kalin run wenna one. Browser eka wahuwath data MySQL eke save wela thiyenawa.

For folder details, see the [project structure](docs/architecture/PROJECT_STRUCTURE.md). For setup or individual services, see the [startup guide](docs/guides/STARTUP_GUIDE.md).
