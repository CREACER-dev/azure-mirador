@echo off
chcp 65001 >nul
title Azure Mirador
cd /d "%~dp0"

echo.
echo   ============================================
echo      AZURE MIRADOR - iniciando...
echo   ============================================
echo.

REM --- 1. Comprobar que Node.js este instalado ---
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

REM --- 1b. Comprobar que la version de Node sea 18 o superior ---
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODEMAJOR=%%v
if %NODEMAJOR% LSS 18 (
  echo   [!] Tu Node.js es muy antiguo ^(version %NODEMAJOR%^). Se necesita 18 o superior.
  echo.
  echo   Actualizalo desde:  https://nodejs.org   ^(boton verde "LTS"^)
  echo.
  pause
  exit /b 1
)

REM --- 2. Instalar dependencias la primera vez ---
if not exist "server\node_modules" (
  echo   [1/3] Instalando componentes del servidor... ^(solo la primera vez^)
  call npm install --prefix server --no-audit --no-fund >nul 2>nul
  if errorlevel 1 ( echo   [!] Fallo la instalacion del servidor. & pause & exit /b 1 )
)
if not exist "web\node_modules" (
  echo   [2/3] Instalando componentes de la interfaz... ^(solo la primera vez^)
  call npm install --prefix web --no-audit --no-fund >nul 2>nul
  if errorlevel 1 ( echo   [!] Fallo la instalacion de la interfaz. & pause & exit /b 1 )
)

REM --- 3. Crear el .env vacio si no existe (la app pedira los datos en pantalla) ---
if not exist "server\.env" (
  copy /y "server\.env.example" "server\.env" >nul 2>nul
)

echo   [3/3] Encendiendo la aplicacion...
start "Azure Mirador - servidor" /min cmd /c "npm start --prefix server"
start "Azure Mirador - interfaz" /min cmd /c "npm run dev --prefix web"

REM Esperar a que la interfaz responda antes de abrir el navegador
echo.
echo   Esperando a que arranque...
timeout /t 6 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo   ============================================
echo      LISTO. Se abrio en tu navegador:
echo      http://localhost:5173
echo   ============================================
echo.
echo   Para APAGAR la aplicacion, cierra esta ventana
echo   y las dos ventanas minimizadas de "Azure Mirador".
echo.
pause
