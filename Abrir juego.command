#!/bin/bash
# Abre KIDDO ARCADE con recarga en caliente (doble clic en Mac).
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Falta Node.js. Instalá la versión LTS desde https://nodejs.org y volvé a abrir este archivo."
  read -r -p "Enter para cerrar"; exit 1
fi
if [ ! -d node_modules ]; then echo "Primera vez: instalando (1-2 minutos)..."; npm install --no-audit --no-fund || { read -r -p "Error instalando. Enter para cerrar"; exit 1; }; fi
( sleep 3; open "http://localhost:5173/"; open "http://localhost:5173/?gallery" ) &
echo "Dejá esta ventana abierta mientras trabajás. Para cerrar el juego: Ctrl+C."
npx vite --host
