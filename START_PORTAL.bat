@echo off
title BCRESEARCH.net // Web Portal Dev Server
color 0b
cls
echo ==============================================================================
echo    BC RESEARCH // WEB PORTAL (Next.js 16 + Tailwind CSS)
echo ==============================================================================
echo.
echo [1/2] Starting Next.js Dev Server...
cd /d "%~dp0"
start "" npm run dev
timeout /t 3 /nobreak >nul
echo [2/2] Launching http://localhost:3000 in browser...
start http://localhost:3000
echo.
echo [STATUS] Portal running on http://localhost:3000
echo.
exit
