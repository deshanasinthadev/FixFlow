@echo off
setlocal enabledelayedexpansion
title FixFlow
cd /d "%~dp0"

echo ============================================================
echo   FixFlow - Repair Shop Management
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js was not found on this PC.
    echo.
    echo   1. Open https://nodejs.org
    echo   2. Download the LTS installer and run it ^(keep the default options^)
    echo   3. Close this window, then double-click FixFlow again
    echo.
    pause
    exit /b 1
)

where python >nul 2>nul
if errorlevel 1 (
    where py >nul 2>nul
    if errorlevel 1 (
        echo [WARNING] Python 3 was not found - AI diagnosis and the bundled
        echo           database engine need it.
        echo           Install it from https://python.org ^(tick "Add Python to PATH"^).
        echo.
        timeout /t 5 >nul
    )
)

if not exist ".data\install.json" (
    echo First run - preparing FixFlow. This can take a few minutes...
    echo.
    node scripts\fixflow.mjs setup
    if errorlevel 1 (
        echo.
        echo [ERROR] Setup failed. See the messages above.
        echo         Logs are in the .data\logs folder.
        pause
        exit /b 1
    )
    echo.
)

node scripts\fixflow.mjs start
set EXITCODE=%errorlevel%

REM 130 / -1073741510 (0xC000013A) = the user pressed Ctrl+C or closed the window: normal stop.
if "%EXITCODE%"=="0" goto :done
if "%EXITCODE%"=="130" goto :done
if "%EXITCODE%"=="-1073741510" goto :done

echo.
echo [ERROR] FixFlow stopped with an error ^(code %EXITCODE%^).
echo         Check the .data\logs folder, or run "Setup FixFlow.bat".
pause

:done
endlocal
