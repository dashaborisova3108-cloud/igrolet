@echo off
cd /d "%~dp0"
node server\codex\start.mjs
if errorlevel 1 pause
