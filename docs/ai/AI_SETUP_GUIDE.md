# Copilot setup

Follow [Installation and user guide](../guides/INSTALLATION_GUIDE.md) to configure an isolated MySQL database, JWT secret and exact frontend origin. The Node service creates Copilot tables through `database/migrations/001-core.sql`. Configure the connected React build with the public API origin.

```powershell
Set-Location 'frontend/connected'
$env:VITE_FIXFLOW_API = 'http://127.0.0.1:4190'
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4179
```

Sign in and open **FixFlow Copilot**. Start a chat, choose a language and use a suggested prompt. If you want predictions, train a Python artifact from authorized labeled data and start the service as described in the installation guide. Set server-side `ML_ORIGIN=http://127.0.0.1:4191`. An external language model and paid API key are unnecessary for the supported intent, history, and report features.

For tests, run `npm.cmd test` in `server` and in the app directory. Set `FIXFLOW_TEST_MYSQL_DATABASE` to an isolated `fixflow_test` schema to enable the end-to-end HTTP suite. Run `python -B -m unittest discover -s ai` from the repository root for the predictor checks.
