@echo off
chcp 65001 >nul
title Azure Mirador
cd /d "%~dp0"
set PUERTO=3000

echo.
echo   ============================================
echo      AZURE MIRADOR
echo   ============================================
echo.

REM --- Si ya esta abierto, solo mostramos la ventana del navegador ---
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort %PUERTO% -State Listen -EA SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  echo   Ya estaba abierto. Te llevo a la aplicacion...
  start "" "http://localhost:%PUERTO%"
  ping -n 3 127.0.0.1 >nul
  exit /b 0
)

REM --- 1. Node.js instalado ---
where node >nul 2>nul
if errorlevel 1 (
  echo   [!] No encuentro Node.js en este equipo.
  echo.
  echo   Instalalo desde:  https://nodejs.org   ^(boton verde "LTS"^)
  echo   Luego vuelve a abrir este archivo.
  echo.
  pause
  exit /b 1
)

REM --- 2. Version 18 o superior ---
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODEMAJOR=%%v
if %NODEMAJOR% LSS 18 (
  echo   [!] Tu Node.js es muy antiguo ^(version %NODEMAJOR%^). Se necesita 18 o superior.
  echo.
  echo   Actualizalo desde:  https://nodejs.org   ^(boton verde "LTS"^)
  echo.
  pause
  exit /b 1
)

REM --- 3. Instalar dependencias la primera vez ---
if not exist "server\node_modules" (
  echo   [1/3] Instalando el servidor... ^(solo la primera vez, tarda un poco^)
  call npm install --prefix server --no-audit --no-fund >nul 2>nul
  if errorlevel 1 ( echo   [!] Fallo la instalacion del servidor. & pause & exit /b 1 )
)
if not exist "web\node_modules" (
  echo   [2/3] Instalando la interfaz... ^(solo la primera vez^)
  call npm install --prefix web --no-audit --no-fund >nul 2>nul
  if errorlevel 1 ( echo   [!] Fallo la instalacion de la interfaz. & pause & exit /b 1 )
)

REM --- 4. Compilar la interfaz si hace falta ---
if not exist "web\dist\index.html" (
  echo   [3/3] Preparando la interfaz...
  call npm run build --prefix web >nul 2>nul
  if errorlevel 1 ( echo   [!] Fallo la preparacion de la interfaz. & pause & exit /b 1 )
)

REM --- 5. Crear el .env vacio si no existe (la app pedira los datos en pantalla) ---
if not exist "server\.env" copy /y "server\.env.example" "server\.env" >nul 2>nul

REM --- 6. Arrancar SIN ventana de consola ---
echo   Encendiendo...
start "" wscript.exe "iniciar-oculto.vbs"

REM --- 7. Esperar a que el servidor este escuchando (hasta 40 s) ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "$fin=(Get-Date).AddSeconds(40); while((Get-Date) -lt $fin){ if(Get-NetTCPConnection -LocalPort %PUERTO% -State Listen -ErrorAction SilentlyContinue){ exit 0 }; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
  echo.
  echo   [!] No arranco. Revisa el archivo  mirador.log  para ver el detalle.
  echo.
  pause
  exit /b 1
)

start "" "http://localhost:%PUERTO%"

echo.
echo   ============================================
echo      LISTO. Se abrio en tu navegador:
echo      http://localhost:%PUERTO%
echo   ============================================
echo.
echo   La aplicacion queda corriendo en segundo plano.
echo   Puedes cerrar esta ventana sin problema.
echo.
echo   Para APAGARLA: doble clic en  CERRAR.bat
echo.
ping -n 7 127.0.0.1 >nul
exit /b 0
