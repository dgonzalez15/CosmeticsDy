````markdown
# Railway Setup (Legacy)

Este documento es histórico (legacy). La implementación actual usa Next.js como servidor principal.

Si vas a desplegar la versión Next, usa la guía principal en el README.

---

# Proyecto: DyCosmetic - Sistema de Catálogo e Inventario

## Servicios Necesarios en Railway

Este proyecto necesita **Python** y **Node.js** para funcionar correctamente.

### Configuración en Railway:

#### 1. **Variables de Entorno Necesarias:**
```
PGHOST=<tu-host-de-postgres>
PGUSER=<tu-usuario>
PGPASSWORD=<tu-password>
PGDATABASE=<tu-database>
PGPORT=5432
PORT=3000
PYTHON_BACKEND_URL=http://localhost:8000
```

#### 2. **Buildpacks (en orden):**
- Python (heroku/python)
- Node.js (heroku/nodejs)

#### 3. **Comando de Inicio (Start Command):**
```bash
sh -c 'cd inventory_app/backend && python3 -m pip install -r requirements.txt && python3 -m uvicorn main:app --host 0.0.0.0 --port 8000 & cd ../.. && node server.js'
```

#### 4. **Archivos Necesarios:**
- `Procfile` - Define el comando de inicio
- `runtime.txt` - Especifica la versión de Python
- `requirements.txt` - Dependencias de Python (en la raíz)
- `package.json` - Dependencias de Node.js

### Estructura del Proyecto:
```
catalog-app-2/
├── Procfile                          # Comando de inicio para Railway
├── runtime.txt                       # Versión de Python
├── requirements.txt                  # Dependencias Python (raíz)
├── package.json                      # Dependencias Node.js
├── server.js                         # Servidor Node.js (puerto 3000)
├── inventory_app/
│   └── backend/
│       ├── main.py                   # Servidor FastAPI (puerto 8000)
│       └── requirements.txt          # Dependencias Python originales
└── public/
    ├── index.html                    # Admin Panel
    ├── catalog.html                  # Catálogo Público
    └── inventory/                    # Frontend React compilado
        └── index.html

```

### Verificación Local:
```bash
# Instalar dependencias Python
pip install -r requirements.txt

# Iniciar ambos servidores
./start-all.sh
```

### URLs del Sistema:
- **Admin Panel:** https://dycosmetic-production.up.railway.app/
- **Catálogo Público:** https://dycosmetic-production.up.railway.app/catalog.html
- **Sistema de Inventario:** https://dycosmetic-production.up.railway.app/inventory
- **API Backend Python:** http://localhost:8000 (interno, proxy a través de /inventory-api/*)

### Notas Importantes:
1. El servidor Node.js (puerto 3000) hace de proxy para las peticiones a `/inventory-api/*`
2. El servidor Python (puerto 8000) maneja el procesamiento de archivos Excel
3. Ambos servidores deben estar corriendo simultáneamente para que el sistema funcione

````
