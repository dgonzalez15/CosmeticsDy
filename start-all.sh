#!/bin/bash

# Script para iniciar Landing (Next.js) + API Inventario (FastAPI)
# Nota: el servidor Node legacy (server.js) es opcional y ya no es necesario para el catálogo/admin modernos.

echo "🚀 Iniciando DyCosmetic - Catálogo + Inventario"
echo ""

# Colores
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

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

echo "${BLUE}📦 Configurando entorno virtual de Python...${NC}"

# Crear .venv si no existe (local)
if [ ! -d ".venv" ]; then
  "$PYTHON" -m venv .venv
fi

if [ -x "./.venv/Scripts/python.exe" ]; then
  PYTHON="./.venv/Scripts/python.exe"
elif [ -x "./.venv/bin/python" ]; then
  PYTHON="./.venv/bin/python"
fi

"$PYTHON" -m pip install -r requirements.txt > /dev/null 2>&1

echo "${GREEN}✅ Dependencias instaladas${NC}"
echo ""

echo "${BLUE}🐍 Iniciando backend de Inventario (FastAPI) en puerto 5000...${NC}"
"$PYTHON" -m uvicorn main:app --host 0.0.0.0 --port 5000 --reload > /dev/null 2>&1 &
PYTHON_PID=$!

echo "${GREEN}✅ Backend Python iniciado (PID: $PYTHON_PID)${NC}"
echo ""

# Esperar un momento para que Python inicie
sleep 2

echo "${BLUE}⚡ Iniciando Landing (Next.js) en puerto 3007...${NC}"
npm run dev -- -p 3007 > /dev/null 2>&1 &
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
echo "API Inventario (Python):         http://127.0.0.1:5000/api/ping"
echo "API Inventario (vía Next proxy): http://localhost:3007/inventory-api/api/ping"
echo "API Productos (Next):            http://localhost:3007/api/products"
echo ""
echo "Para detener los servidores presiona Ctrl+C"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Esperar y manejar Ctrl+C
trap "echo ''; echo '🛑 Deteniendo servidores...'; kill $PYTHON_PID $NEXT_PID 2>/dev/null; echo '✅ Servidores detenidos'; exit 0" INT

# Mantener el script corriendo
wait
