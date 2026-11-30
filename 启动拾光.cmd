@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 or later, then run this file again.
  pause
  exit /b 1
)
if not exist "node_modules\ws\package.json" (
  call npm ci --omit=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Open http://127.0.0.1:3210 in your browser after the server starts.
echo Press Ctrl+C to stop the server.
node server/index.mjs
if errorlevel 1 pause
