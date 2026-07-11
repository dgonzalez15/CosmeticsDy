#!/bin/bash
# Script para verificar el estado del inventario

echo "=========================================="
echo "🔍 ESTADO DEL INVENTARIO"
echo "=========================================="
echo ""

# Verificar puertos
echo "📡 Servicios activos:"
echo ""
if lsof -nP -iTCP:5050 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "  ✅ FastAPI en http://127.0.0.1:5050"
else
  echo "  ❌ FastAPI NO está corriendo"
  echo "     Ejecuta: bash start-all.sh"
fi

if lsof -nP -iTCP:3007 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "  ✅ Next.js en http://localhost:3007"
else
  echo "  ❌ Next.js NO está corriendo"
  echo "     Ejecuta: bash start-all.sh"
fi

echo ""
echo "📊 Datos en memoria:"
echo ""

# Verificar si hay Excel cargado
RESPONSE=$(curl -sS "http://127.0.0.1:5050/sheets" 2>/dev/null)

if [ $? -eq 0 ] && [ ! -z "$RESPONSE" ]; then
  SHEETS=$(echo "$RESPONSE" | python3 -c "import sys, json; d=json.load(sys.stdin); print(', '.join(d.keys()))" 2>/dev/null)
  
  if [ ! -z "$SHEETS" ]; then
    echo "  ✅ Excel cargado con hojas: $SHEETS"
    
    # Contar filas en cada hoja
    echo "$RESPONSE" | python3 -c "
import sys, json
d = json.load(sys.stdin)
for sheet, info in d.items():
    rows = len(info.get('data', []))
    print(f'     {sheet}: {rows} filas')
" 2>/dev/null
  else
    echo "  ⚠️  NO hay Excel cargado en memoria"
    echo "     Ve a http://localhost:3007/inventory"
    echo "     Y haz click en '📁 Cargar Excel'"
  fi
else
  echo "  ❌ No se pudo conectar al backend"
fi

echo ""
echo "=========================================="
echo "💡 ACCESOS RÁPIDOS"
echo "=========================================="
echo ""
echo "  Inventario: http://localhost:3007/inventory"
echo "  Catálogo:   http://localhost:3007/catalog"
echo "  Admin:      http://localhost:3007/admin"
echo ""
