@echo off
chcp 65001 >nul
title Cerrar Azure Mirador
cd /d "%~dp0"

echo.
echo   Cerrando Azure Mirador...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = @(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique); if ($p.Count -gt 0) { foreach ($id in $p) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }; Write-Host '   Listo, la aplicacion se cerro.' } else { Write-Host '   No estaba abierta.' }"

echo.
ping -n 4 127.0.0.1 >nul
exit /b 0
