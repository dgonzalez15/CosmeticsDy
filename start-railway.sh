#!/bin/bash

set -e

export PORT=${PORT:-3000}
export PYTHON_PORT=${PYTHON_PORT:-5000}
export PYTHON_BACKEND_URL=${PYTHON_BACKEND_URL:-http://127.0.0.1:${PYTHON_PORT}}

echo "🚀 Iniciando servidor Python (FastAPI) en puerto $PYTHON_PORT..."
python3 -m uvicorn main:app --host 0.0.0.0 --port "$PYTHON_PORT" &
PYTHON_PID=$!

echo "⏰ Esperando a que Python esté listo..."
sleep 3

echo "🚀 Iniciando Next.js en puerto $PORT..."

if [ ! -f ".next/BUILD_ID" ]; then
  echo "🧱 No existe build de Next (.next). Ejecutando build..."
  npm run build
fi

trap "echo '🛑 Deteniendo servidores...'; kill $PYTHON_PID 2>/dev/null || true; exit 0" INT TERM

./node_modules/.bin/next start -p "$PORT"

kill $PYTHON_PID 2>/dev/null || true
