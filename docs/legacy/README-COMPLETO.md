````markdown
# 🌸 DyCosmetic - Sistema Completo de Catálogo e Inventario

Este documento es histórico (legacy). La implementación actual del catálogo/admin usa Next.js (App Router).

---

Sistema integrado para gestión de productos cosméticos con catálogo público, panel administrativo y gestión de inventario Excel.

## ✨ Características

### 📋 Catálogo Público
- Visualización de productos con imágenes
- Diseño responsivo y moderno
- Categorías y precios

### 🔐 Panel Administrativo
- CRUD completo de productos
- Protección con autenticación HTTP Basic
- Gestión de imágenes, categorías y precios
- Botones de navegación rápida

### 📦 Gestión de Inventario
- Carga de archivos Excel (.xlsx, .xls)
- Edición en línea de productos
- Exportar inventario actualizado
- Integración completa con el catálogo

## 🚀 Inicio Rápido

### Requisitos
- Node.js 18+
- Python 3.8+
- PostgreSQL (para producción)

### Instalación

```bash
# 1. Instalar dependencias de Node.js
npm install

# 2. Instalar dependencias de Python (para inventario)
cd inventory_app/backend
pip3 install -r requirements.txt
cd ../..

# 3. Configurar variables de entorno (opcional)
cp .env.example .env
```

### Ejecutar Todo

```bash
# Iniciar catálogo + inventario
./start-all.sh
```

Esto iniciará:
- **Backend Python (FastAPI)** en puerto 8000
- **Servidor Node.js** en puerto 3000

### Acceder

- 📋 **Catálogo Público**: http://localhost:3000/catalog.html
- 🔐 **Panel Admin**: http://localhost:3000/ (usuario: admin, contraseña: admin123)
- 📦 **Gestión Inventario**: http://localhost:3000/inventory

## 🔧 Configuración

### Variables de Entorno

```bash
# Autenticación
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123

# Base de datos (producción)
DATABASE_URL=postgresql://user:pass@host:port/db

# Backend de inventario
PYTHON_BACKEND_URL=http://localhost:8000
```

## 📂 Estructura

```
catalog-app-2/
├── server.js              # Servidor Node.js con proxy
├── public/                # Frontend
│   ├── index.html        # Panel admin
│   ├── catalog.html      # Catálogo público
│   ├── app.js            # Lógica frontend
│   └── inventory/        # App de inventario (React build)
├── inventory_app/        # Código fuente inventario
│   ├── frontend/         # React + TypeScript + Vite
│   └── backend/          # FastAPI + Python
├── data/
│   └── products.json     # Datos (desarrollo)
└── start-all.sh          # Script de inicio
```

## 🎨 Personalización

Los colores y estilos siguen el tema rosa/púrpura de DyCosmetic:
- Gradiente principal: `#f5e6f0` → `#e9d5e3` → `#ddc4d6`
- Botones: `#584b55` (oscuro) y `#d8a7c9` (claro)

## 🚢 Despliegue

### Railway

1. Conecta tu repositorio GitHub
2. Agrega un servicio de Postgres
3. Configura variables de entorno
4. ¡Listo!

El servidor detecta automáticamente Railway y configura SSL para Postgres.

## 📝 API

### Catálogo
- `GET /api/products` - Listar productos
- `POST /api/products` - Crear producto (requiere auth)
- `PUT /api/products/:id` - Actualizar (requiere auth)
- `DELETE /api/products/:id` - Eliminar (requiere auth)

### Inventario (proxy a Python)
- `POST /inventory-api/upload` - Subir Excel
- `GET /inventory-api/sheets` - Listar hojas
- `PUT /inventory-api/product/:id` - Actualizar producto
- `POST /inventory-api/product` - Agregar producto
- `DELETE /inventory-api/product/:id` - Eliminar
- `GET /inventory-api/export` - Exportar Excel

## 🛠️ Desarrollo

### Solo Catálogo
```bash
node server.js
```

### Solo Inventario Backend
```bash
cd inventory_app/backend
python3 -m uvicorn main:app --reload
```

### Inventario Frontend (desarrollo)
```bash
cd inventory_app/frontend
npm run dev
```

## 📄 Licencia

MIT - DyCosmetic © 2025

---

**Hecho con 💜 para belleza natural**

````
