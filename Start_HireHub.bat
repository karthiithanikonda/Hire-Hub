@echo off
title Hire-Hub
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get version 22.13 or newer from https://nodejs.org
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  echo Your Node.js is too old. Get version 22.13 or newer from https://nodejs.org
  pause
  exit /b 1
)
echo Preparing Hire-Hub. The first time takes a few minutes.
call npm install --no-audit --no-fund
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
echo Keep this window open while you use Hire-Hub.
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:4300"
call npm start
pause
exit /b 0
:failed
echo Something went wrong. Read the lines above.
pause
exit /b 1
