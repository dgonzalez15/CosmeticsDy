#!/usr/bin/env bash

# Este script ejecuta ambos servidores en Railway.
# - Next.js escucha en $PORT (expuesto públicamente)
# - FastAPI escucha en $PYTHON_PORT (interno) y Next hace proxy vía /inventory-api/*

if [ -z "$PORT" ]; then
  export PORT=3000
fi

if [ -z "$PYTHON_PORT" ]; then
  export PYTHON_PORT=5000
fi

export PYTHON_BACKEND_URL=${PYTHON_BACKEND_URL:-http://127.0.0.1:${PYTHON_PORT}}

# Inicia Python en segundo plano
cd /app
echo "🚀 Iniciando servidor Python (FastAPI) (puerto $PYTHON_PORT)..."
python3 -m uvicorn main:app --host 0.0.0.0 --port "$PYTHON_PORT" &
PYTHON_PID=$!

# Espera a que Python esté listo
echo "⏰ Esperando a que Python esté listo..."
sleep 3

echo "🚀 Iniciando Next.js (puerto $PORT)..."

if [ ! -f ".next/BUILD_ID" ]; then
  echo "🧱 No existe build de Next (.next). Ejecutando build..."
  npm run build
fi

trap "echo '🛑 Deteniendo servidores...'; kill $PYTHON_PID 2>/dev/null || true; exit 0" INT TERM

./node_modules/.bin/next start -p "$PORT"

# Limpieza
kill $PYTHON_PID 2>/dev/null