@echo off
setlocal enabledelayedexpansion
title FixFlow - Setup
cd /d "%~dp0"

echo ============================================================
echo   FixFlow setup (safe to run again at any time)
echo ============================================================
echo.
echo This checks Node.js / Python, installs the AI packages,
echo prepares the database and adds a desktop shortcut.
echo Your existing records are never deleted.
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed. Get the LTS version from https://nodejs.org
    pause
    exit /b 1
)

node scripts\fixflow.mjs setup
if errorlevel 1 (
    echo.
    echo [ERROR] Setup failed - see the messages above.
    pause
    exit /b 1
)

echo.
echo Creating a desktop shortcut...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\windows-shortcut.ps1" >nul 2>nul
if errorlevel 1 (
    echo [..] Could not create the shortcut automatically - you can drag FixFlow.bat
    echo      to the desktop yourself.
) else (
    echo [OK] "FixFlow" shortcut added to the desktop.
)

echo.
echo ============================================================
echo   Setup finished. Double-click "FixFlow" to start.
echo ============================================================
pause
endlocal
