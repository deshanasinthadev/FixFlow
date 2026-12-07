@echo off
setlocal enabledelayedexpansion
title FixFlow Demo Startup
cd /d "%~dp0"

echo ============================================================
echo  FixFlow demo startup
echo  Repairs, inventory, POS, billing and customer portal
echo ============================================================
echo.

REM ---------- 1. Tool checks ---------------------------------
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not on PATH.
    echo         Install Node.js 18 or newer from https://nodejs.org and re-run this script.
    exit /b 1
)
where python >nul 2>nul
if errorlevel 1 (
    where py >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] Python 3 is not installed or not on PATH.
        echo         Install Python 3.10 or newer from https://python.org and re-run this script.
        exit /b 1
    )
    set "PY=py -3"
) else (
    set "PY=python"
)

REM ---------- 2. Configuration ------------------------------
if not exist "server\.env" (
    copy /y "server\.env.example" "server\.env" >nul
    echo [OK] Created server\.env from server\.env.example — check DB_USER / DB_PASSWORD if MySQL needs other credentials.
)

REM ---------- 3. Backend dependencies -----------------------
echo.
echo [1/6] Installing backend dependencies...
cd server
if not exist node_modules (
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo [ERROR] npm install failed for the backend. See the output above.
        exit /b 1
    )
)

REM ---------- 4. MySQL connectivity -------------------------
echo [2/6] Verifying MySQL connectivity...
call npm run ping
if errorlevel 1 (
    echo [ERROR] Cannot reach the MySQL server.
    echo         - Make sure the MySQL service is running ^(services.msc ^> MySQL^).
    echo         - Check DB_HOST / DB_PORT / DB_USER / DB_PASSWORD in server\.env.
    echo         - Create the user if needed: CREATE USER 'fixflow'@'localhost' IDENTIFIED BY 'fixflow'; GRANT ALL ON fixflow_demo.* TO 'fixflow'@'localhost';
    exit /b 1
)
echo [OK] MySQL is reachable.

REM ---------- 5. Migrations ---------------------------------
echo [3/6] Applying database migrations (additive only)...
call npm run migrate
if errorlevel 1 (
    echo [ERROR] Migration failed. See the output above.
    exit /b 1
)
echo [OK] Schema is ready.

REM ---------- 6. Demo data check ----------------------------
echo [4/6] Checking demo data...
call npm run seed:check
if errorlevel 2 (
    echo [..] Demo records are missing — populating now ^(insert-only, never deletes^)...
    call npm run seed
    if errorlevel 1 (
        echo [ERROR] Seeding failed. See the output above.
        exit /b 1
    )
    echo [OK] Demo records inserted.
) else (
    echo [OK] Demo records already present — nothing was changed.
)
cd ..

REM ---------- 7. Python AI service --------------------------
echo [5/6] Preparing the Python AI service...
if not exist "ai-service\.venv" (
    %PY% -m venv ai-service\.venv
    if errorlevel 1 (
        echo [ERROR] Could not create the Python virtual environment.
        exit /b 1
    )
)
"ai-service\.venv\Scripts\python.exe" -m pip install -q -r ai-service\requirements.txt
if errorlevel 1 (
    echo [ERROR] Could not install the Python AI dependencies.
    exit /b 1
)

REM ---------- 8. Start services -----------------------------
echo [6/6] Starting services...
start "FixFlow AI service (port 8090)" /min cmd /k "ai-service\.venv\Scripts\python.exe -m uvicorn app:app --app-dir ai-service --host 0.0.0.0 --port 8090"
start "FixFlow API (port 5174)" cmd /k "cd /d "%~dp0server" && npm start"
start "FixFlow frontend (port 8443)" cmd /k "cd /d "%~dp0FixFlow UI Design" && if not exist node_modules npm install && npm run dev"

echo.
echo ============================================================
echo  FixFlow is starting:
echo    * Frontend  http://localhost:8443
echo    * API       http://localhost:5174/api/health
echo    * AI        http://localhost:8090/health
echo
echo  Demo accounts (password Demo@123):
echo    admin@fixflow.com  manager@fixflow.com
echo    technician@fixflow.com  cashier@fixflow.com  customer@fixflow.com
echo
echo  This script never resets the database or deletes records.
echo  Close the service windows to stop the demo.
echo ============================================================
timeout /t 8 >nul
start "" http://localhost:8443
endlocal
