@echo off
cd /d "%~dp0"
title TH-ZH-MY Cartoon Video Maker
if not exist .env (
  copy .env.example .env >nul
  echo Created .env. Add your Gemini API key, then run this file again.
  notepad .env
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing required Node.js packages...
  call npm install
  if errorlevel 1 goto error
)
call npm run start
if errorlevel 1 goto error
echo.
echo Finished. Videos are in output\videos
pause
exit /b 0
:error
echo.
echo Something went wrong. Read the error above.
pause
exit /b 1
