#!/usr/bin/env bash

set -euo pipefail

export PORT="${PORT:-3000}"
export PYTHON_PORT="${PYTHON_PORT:-5000}"
export PYTHON_BACKEND_URL="${PYTHON_BACKEND_URL:-http://127.0.0.1:${PYTHON_PORT}}"

echo "Iniciando FastAPI en puerto ${PYTHON_PORT}..."
python3 -m uvicorn main:app --host 0.0.0.0 --port "${PYTHON_PORT}" &
PYTHON_PID=$!

echo "Esperando health check de FastAPI..."
for attempt in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PYTHON_PORT}/api/ping" >/dev/null 2>&1; then
    echo "FastAPI listo."
    break
  fi

  if [ "$attempt" -eq 20 ]; then
    echo "FastAPI no respondió a tiempo."
    kill "${PYTHON_PID}" 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

echo "Iniciando Next.js en puerto ${PORT}..."
./node_modules/.bin/next start -p "${PORT}" &
NEXT_PID=$!

cleanup() {
  kill "${NEXT_PID}" 2>/dev/null || true
  kill "${PYTHON_PID}" 2>/dev/null || true
}

trap cleanup INT TERM EXIT

wait -n "${NEXT_PID}" "${PYTHON_PID}"
exit_code=$?
cleanup
exit "${exit_code}"

