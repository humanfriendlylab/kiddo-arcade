@echo off
rem Abre KIDDO ARCADE con recarga en caliente (doble clic en Windows).
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta Node.js. Instala la version LTS desde https://nodejs.org & pause & exit /b 1)
if not exist node_modules (echo Primera vez: instalando... & call npm install --no-audit --no-fund)
start "" cmd /c "timeout /t 3 >nul & start http://localhost:5173/ & start http://localhost:5173/?gallery"
echo Deja esta ventana abierta mientras trabajas. Para cerrar: Ctrl+C.
call npx vite --host
