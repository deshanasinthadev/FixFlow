@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo Install Node.js 24 before starting FixFlow.
    exit /b 1
)
node scripts/startup/start-demo.mjs %*
exit /b %ERRORLEVEL%
