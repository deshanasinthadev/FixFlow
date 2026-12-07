#!/usr/bin/env bash
# Stop the three dev services (API, frontend, AI) if they are running.
# Sandbox/testing helper — START_DEMO.bat never stops or resets anything.
pkill -f 'src/index[.]ts' 2>/dev/null
pkill -f 'bin[/]vite' 2>/dev/null
pkill -f 'uvicorn app:[a]pp' 2>/dev/null
sleep 1
exit 0
