@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js is not found. Install it once from https://nodejs.org/
 pause
 exit /b 1
)
node host.cjs
pause
