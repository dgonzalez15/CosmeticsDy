#!/bin/bash
echo "=== PUERTOS ACTIVOS ==="
lsof -nP -iTCP:3007,5050,5051,8000 -sTCP:LISTEN 2>/dev/null || echo "Ningún puerto activo"

echo -e "\n=== PROCESOS ==="
ps aux | egrep "uvicorn|next-server|next dev" | grep -v egrep | head -n 10 || echo "Ningún proceso"

echo -e "\n=== COMANDO PARA LEVANTAR TODO ==="
echo "bash start-all.sh"
echo ""
echo "Esto levanta:"
echo "  - FastAPI en http://127.0.0.1:5050"
echo "  - Next.js en http://localhost:3007"
echo ""
echo "Inventario: http://localhost:3007/inventory"
