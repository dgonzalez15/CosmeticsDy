#!/bin/bash

# Script para iniciar Landing (Next.js) + API Inventario (FastAPI)
# Nota: el servidor Node legacy (server.js) es opcional y ya no es necesario para el catálogo/admin modernos.

echo "🚀 Iniciando DyCosmetic - Catálogo + Inventario"
echo ""

# Colores
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

port_in_use() {
  local port="$1"
  lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
}

# Resolver intérprete Python (Windows Git Bash / Linux)
PYTHON=""
if [ -x "./.venv/Scripts/python.exe" ]; then
  PYTHON="./.venv/Scripts/python.exe"
elif [ -x "./.venv/bin/python" ]; then
  PYTHON="./.venv/bin/python"
elif command -v python3 &> /dev/null; then
  PYTHON="python3"
elif command -v python &> /dev/null; then
  PYTHON="python"
fi

if [ -z "$PYTHON" ]; then
  echo "❌ Python no está instalado. Instala Python 3.10+"
  exit 1
fi

# Verificar si Node.js está instalado
if ! command -v node &> /dev/null; then
    echo "❌ Node.js no está instalado. Por favor instala Node.js 18+"
    exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "📦 Instalando dependencias Node con lockfile..."
  npm ci
fi

echo "${BLUE}📦 Configurando entorno virtual de Python...${NC}"

# Crear .venv si no existe (local)
if [ ! -d ".venv" ]; then
  "$PYTHON" -m venv .venv
fi

# Detectar Python del venv (macOS/Linux usa bin/, Windows usa Scripts/)
if [ -x "./.venv/bin/python" ]; then
  PYTHON="./.venv/bin/python"
elif [ -x "./.venv/Scripts/python.exe" ]; then
  PYTHON="./.venv/Scripts/python.exe"
fi

"$PYTHON" -m pip install -q -r requirements.txt

echo "${GREEN}✅ Dependencias instaladas${NC}"
echo ""

# En macOS, el puerto 5000 suele estar ocupado por servicios del sistema (AirTunes/Control Center).
# Usamos 5050 por defecto y, si está ocupado, buscamos uno alternativo.
PYTHON_PORT="${PYTHON_PORT:-5050}"
if port_in_use "$PYTHON_PORT"; then
  for candidate in 5050 5051 5052 8000 8001; do
    if ! port_in_use "$candidate"; then
      PYTHON_PORT="$candidate"
      break
    fi
  done
fi

export PYTHON_BACKEND_URL="http://127.0.0.1:${PYTHON_PORT}"

echo "${BLUE}🐍 Iniciando backend de Inventario (FastAPI) en puerto ${PYTHON_PORT}...${NC}"
"$PYTHON" -m uvicorn main:app --host 127.0.0.1 --port "$PYTHON_PORT" --reload > .start-all-python.log 2>&1 &
PYTHON_PID=$!

echo "${GREEN}✅ Backend Python iniciado (PID: $PYTHON_PID)${NC}"
echo ""

# Esperar un momento para que Python inicie
sleep 2

echo "${BLUE}⚡ Iniciando Landing (Next.js) en puerto 3007...${NC}"
PYTHON_BACKEND_URL="http://127.0.0.1:${PYTHON_PORT}" npm run dev > .start-all-next.log 2>&1 &
NEXT_PID=$!

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "${GREEN}✨ ¡Todo listo!${NC}"
echo ""
echo "🌐 Landing:             http://localhost:3007/"
echo "🛍️  Catálogo (Next):     http://localhost:3007/catalog"
echo "📦 Inventario (UI legacy): http://localhost:3007/inventory"
echo "🔐 Admin (Next):        http://localhost:3007/admin"
echo ""
echo "API Inventario (Python):         http://127.0.0.1:${PYTHON_PORT}/api/ping"
echo "API Inventario (vía Next proxy): http://localhost:3007/inventory-api/api/ping"
echo "API Productos (Next):            http://localhost:3007/api/products"
echo ""
echo "Logs:"
echo "- FastAPI: .start-all-python.log"
echo "- Next:    .start-all-next.log"
echo ""
echo "Para detener los servidores presiona Ctrl+C"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Esperar y manejar Ctrl+C
trap "echo ''; echo '🛑 Deteniendo servidores...'; kill $PYTHON_PID $NEXT_PID 2>/dev/null; echo '✅ Servidores detenidos'; exit 0" INT

# Mantener el script corriendo
wait
