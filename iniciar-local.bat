@echo off
cd /d "%~dp0"
title CultoBuilder - Servidor Local
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
if %errorlevel% neq 0 (
    echo.
    pause
)