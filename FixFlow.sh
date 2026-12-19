#!/usr/bin/env bash
# FixFlow launcher (Linux / macOS). Windows users: double-click FixFlow.bat.
#
#   ./FixFlow.sh            start FixFlow (first run prepares everything)
#   ./FixFlow.sh stop       stop the services
#   ./FixFlow.sh status     show what is running
#   ./FixFlow.sh backup     save a backup into backups/
set -u
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js 18+ is required: https://nodejs.org"
  exit 1
fi

case "${1:-start}" in
  start)
    if [ ! -f .data/install.json ]; then
      echo "First run — preparing FixFlow (this can take a few minutes)…"
      node scripts/fixflow.mjs setup || { echo "[ERROR] setup failed"; exit 1; }
    fi
    exec node scripts/fixflow.mjs start
    ;;
  stop|status|backup)
    exec node scripts/fixflow.mjs "$1" "${@:2}"
    ;;
  setup)
    exec node scripts/fixflow.mjs setup
    ;;
  *)
    echo "usage: ./FixFlow.sh [start|stop|status|backup|setup]"
    exit 2
    ;;
esac
