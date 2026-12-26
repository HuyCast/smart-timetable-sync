@echo off
title Smart Timetable Sync Launcher
echo Starting Smart Timetable Sync Backend (Port 4000)...
start "Smart Timetable Backend" /min cmd /k "cd /d "%~dp0backend" && npm.cmd run dev"

echo Starting Smart Timetable Sync Frontend...
start "Smart Timetable Frontend" /min cmd /k "cd /d "%~dp0frontend" && npm.cmd run dev"

timeout /t 4 /nobreak >nul
start http://localhost:5173
echo App is running! You can close this launcher window.
