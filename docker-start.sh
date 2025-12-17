#!/bin/bash

# Asegurar variables de puerto por defecto
export PORT=${PORT:-3000}
export PYTHON_PORT=${PYTHON_PORT:-5000}

# Para que el proxy de Next (/inventory-api/*) apunte al backend local del contenedor
export PYTHON_BACKEND_URL=${PYTHON_BACKEND_URL:-http://127.0.0.1:${PYTHON_PORT}}

echo "🚀 Iniciando backend de Inventario (FastAPI) en segundo plano (puerto $PYTHON_PORT)..."
python3 -m uvicorn main:app --host 0.0.0.0 --port "$PYTHON_PORT" &
PYTHON_PID=$!

echo "⏰ Esperando a que Python esté listo..."
sleep 3

echo "🚀 Iniciando Next.js (puerto $PORT)..."

trap "echo '🛑 Deteniendo servidores...'; kill $PYTHON_PID 2>/dev/null || true; exit 0" INT TERM

./node_modules/.bin/next start -p "$PORT"

# Cleanup: si node termina, matar Python
kill $PYTHON_PID 2>/dev/null || true
