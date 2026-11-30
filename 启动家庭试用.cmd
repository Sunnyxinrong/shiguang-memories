@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 or later.
  pause
  exit /b 1
)
if not exist "node_modules\ws\package.json" (
  call npm ci --omit=dev
  if errorlevel 1 exit /b 1
)
if not exist ".env.pilot" (
  call npm run pilot:init
  if errorlevel 1 exit /b 1
)
call npm run pilot:check
if errorlevel 1 (
  pause
  exit /b 1
)
echo Family login is stored privately in .private\pilot-login.txt
echo Open http://127.0.0.1:3212 after the server starts.
call npm run start:pilot
if errorlevel 1 pause
