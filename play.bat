@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed to run the local server: https://nodejs.org & pause & exit /b 1)
node serve.js --open
pause
