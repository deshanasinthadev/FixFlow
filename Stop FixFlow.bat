@echo off
setlocal
title Stop FixFlow
cd /d "%~dp0"

echo Stopping FixFlow services...
node scripts\fixflow.mjs stop
echo.
echo Done. The database keeps every record - start FixFlow again when needed.
timeout /t 4 >nul
endlocal
