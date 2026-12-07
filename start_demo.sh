#!/usr/bin/env bash
# FixFlow demo startup (Linux / macOS twin of START_DEMO.bat).
# Verifies MySQL, migrates, populates missing demo records (insert-only),
# then starts the Python AI service, the API and the frontend.
set -u
cd "$(dirname "$0")"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\033[31m[ERROR] %s\033[0m\n' "$*"; exit 1; }

say "=== FixFlow demo startup ==="

command -v node >/dev/null || fail "Node.js 18+ is required (https://nodejs.org)"
command -v npm >/dev/null || fail "npm is required"
PY=python3
command -v python3 >/dev/null || PY=python
command -v "$PY" >/dev/null || fail "Python 3.10+ is required (https://python.org)"

if [ ! -f server/.env ]; then
  cp server/.env.example server/.env
  echo "[OK] Created server/.env from server/.env.example"
fi

say "[1/6] Backend dependencies"
if [ ! -d server/node_modules ]; then
  (cd server && npm install --no-audit --no-fund) || fail "npm install failed for the backend"
fi

say "[2/6] MySQL connectivity"
(cd server && npm run ping) || fail "Cannot reach MySQL — is the server running? Check DB_* in server/.env"
echo "[OK] MySQL is reachable."

say "[3/6] Database migrations (additive only)"
(cd server && npm run migrate) || fail "Migration failed"

say "[4/6] Demo data check"
set +e
(cd server && npm run seed:check)
status=$?
set -e
if [ "$status" -ge 2 ]; then
  echo "[..] Demo records missing — populating (insert-only, never deletes)…"
  (cd server && npm run seed) || fail "Seeding failed"
else
  echo "[OK] Demo records already present — nothing was changed."
fi

say "[5/6] Python AI service"
if [ ! -d ai-service/.venv ]; then
  "$PY" -m venv ai-service/.venv || fail "Could not create the Python virtual environment"
fi
ai-service/.venv/bin/pip install -q -r ai-service/requirements.txt || fail "Could not install Python AI dependencies"

say "[6/6] Starting services"
mkdir -p .data
ai-service/.venv/bin/python -m uvicorn app:app --app-dir ai-service --host 0.0.0.0 --port 8090 > .data/ai-service.log 2>&1 &
echo $! > .data/ai-service.pid
(cd server && npm start) > .data/api.log 2>&1 &
echo $! > .data/api.pid
(cd "FixFlow UI Design" && { [ -d node_modules ] || npm install --no-audit --no-fund; } && npm run dev) > .data/frontend.log 2>&1 &
echo $! > .data/frontend.pid

sleep 3
say "FixFlow is starting:"
cat <<EOF
  * Frontend  http://localhost:8443
  * API       http://localhost:5174/api/health
  * AI        http://localhost:8090/health

  Demo accounts (password Demo@123):
  admin@fixflow.com  manager@fixflow.com
  technician@fixflow.com  cashier@fixflow.com  customer@fixflow.com

  Logs: .data/*.log   Stop: kill \$(cat .data/*.pid)
  This script never resets the database or deletes records.
EOF
