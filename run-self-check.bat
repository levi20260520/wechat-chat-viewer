@echo off
cd /d %~dp0
echo Running myToke self-check...
npm run self-check
echo.
echo Log file: logs\self-check.log
echo.
pause
