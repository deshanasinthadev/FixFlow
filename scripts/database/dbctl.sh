#!/usr/bin/env bash
# Start/stop the bundled MySQL-protocol server on its own (development helper).
#
# In normal use you never run this: `FixFlow.bat` / `FixFlow.sh` /
# `node scripts/fixflow.mjs start` starts the database automatically when no
# MySQL server is reachable. This script is for inspecting the database alone.
#
# Usage: scripts/database/dbctl.sh {start|stop|restart|status}
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PIDFILE="$ROOT/.data/mysql_sandbox.pid"
LOGFILE="$ROOT/.data/mysql_sandbox.log"
mkdir -p "$ROOT/.data"

if [ -x "$ROOT/ai/.venv/bin/python" ]; then
  PYTHON="$ROOT/ai/.venv/bin/python"
else
  PYTHON="${FIXFLOW_PYTHON:-python3}"
fi

case "${1:-status}" in
  start)
    if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      echo "already running (pid $(cat "$PIDFILE"))"
      exit 0
    fi
    nohup "$PYTHON" "$ROOT/scripts/database/mysql_server.py" \
      --port 3306 --data-dir "$ROOT/.data/duckdb" >> "$LOGFILE" 2>&1 &
    echo $! > "$PIDFILE"
    sleep 1.5
    if kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      echo "started (pid $(cat "$PIDFILE")), log: $LOGFILE"
    else
      echo "FAILED to start — log tail:"
      tail -5 "$LOGFILE"
      exit 1
    fi
    ;;
  stop)
    if [ -f "$PIDFILE" ]; then
      kill "$(cat "$PIDFILE")" 2>/dev/null && echo "stopped ($(cat "$PIDFILE"))"
      rm -f "$PIDFILE"
    else
      echo "not running"
    fi
    ;;
  restart)
    "$0" stop; sleep 1; "$0" start
    ;;
  status)
    if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      echo "running (pid $(cat "$PIDFILE"))"
    else
      echo "stopped"
    fi
    ;;
  *) echo "usage: $0 {start|stop|restart|status}"; exit 2 ;;
esac
