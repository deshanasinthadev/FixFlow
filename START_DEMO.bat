@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo Install Node.js 24 before starting FixFlow.
    pause
    exit /b 1
)
node scripts/startup/start-demo.mjs
set "FIXFLOW_EXIT=%ERRORLEVEL%"
if not "%FIXFLOW_EXIT%"=="0" pause
exit /b %FIXFLOW_EXIT%
