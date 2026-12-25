@echo off
rem Double-click to run the Katta shop on this computer. Close the two windows to stop it.
cd /d "%~dp0"
call npm --prefix server run -s pg:start || (pause & exit /b 1)
start "Katta server" cmd /k npm --prefix server run dev
start "Katta website" cmd /k npm run dev
timeout /t 6 /nobreak >nul
start "" http://localhost:8080
