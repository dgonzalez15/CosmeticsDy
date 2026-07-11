# Guía rápida de desarrollo local

Esta guía reúne los comandos habituales de DyCosmetic. Todos deben ejecutarse desde:

```bash
cd /Users/dgonzalez15/Downloads/DG
```

## Iniciar el proyecto

### 1. Iniciar PostgreSQL

```bash
brew services start postgresql@17
```

Comprobar que responde:

```bash
/opt/homebrew/opt/postgresql@17/bin/pg_isready -h localhost -p 5432
```

La respuesta correcta es:

```text
localhost:5432 - accepting connections
```

### 2. Iniciar Next.js

```bash
npm run dev
```

La tienda estará disponible en http://localhost:3007.

### 3. Iniciar FastAPI cuando se use inventario Excel

En una segunda terminal:

```bash
cd /Users/dgonzalez15/Downloads/DG
source .venv/bin/activate
set -a
source .env.local
set +a
uvicorn main:app --host 127.0.0.1 --port 5050 --reload
```

## URLs locales

- Inicio: http://localhost:3007
- Catálogo: http://localhost:3007/catalog
- Carrito: http://localhost:3007/cart
- Checkout: http://localhost:3007/checkout
- Administración: http://localhost:3007/admin/login
- Pedidos: http://localhost:3007/admin/orders
- Inventario Excel: http://localhost:3007/inventory

Las credenciales de desarrollo se crean mediante `npm run db:seed`. Consulta `ADMIN_EMAIL` y `ADMIN_BOOTSTRAP_PASSWORD` en tu `.env.local`; no copies estas credenciales a staging o producción.

## Primera instalación

```bash
npm ci
set -a
source .env.local
set +a
npm run db:generate
npm run db:deploy
npm run db:seed
npx playwright install chromium
```

Para preparar Python:

```bash
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
```

## Calidad y pruebas

Validación rápida:

```bash
npm run lint
npm run typecheck
npm test
```

Build de producción:

```bash
npm run build
```

Prueba completa en segundo plano:

```bash
npm run test:e2e
```

Ver las pruebas en la interfaz gráfica de Playwright:

```bash
npx playwright test --ui
```

Ver Chromium ejecutando la prueba:

```bash
npx playwright test tests/e2e/commerce-flow.spec.ts --headed
```

Ejecutar paso a paso con el inspector:

```bash
npx playwright test tests/e2e/commerce-flow.spec.ts --debug
```

Pruebas de Python:

```bash
source .venv/bin/activate
ruff check main.py tests/test_inventory.py
pytest
```

## Base de datos y Prisma

Antes de usar migraciones o seed en una terminal nueva, carga el entorno local:

```bash
set -a
source .env.local
set +a
```

Generar Prisma Client después de modificar `schema.prisma`:

```bash
npm run db:generate
```

Crear una migración durante desarrollo:

```bash
npm run db:migrate -- --name nombre_de_la_migracion
```

Aplicar migraciones existentes:

```bash
npm run db:deploy
```

Crear el administrador inicial:

```bash
npm run db:seed
```

## Flujo manual para verificar una compra

1. Crear o publicar un producto desde `/admin`.
2. Buscarlo en `/catalog` y agregarlo al carrito.
3. Completar `/checkout`.
4. Cotizar el envío desde `/admin/orders`.
5. Regresar al enlace de seguimiento del cliente.
6. Consultar las instrucciones bancarias y subir el comprobante.
7. Aprobar o rechazar el comprobante desde administración.
8. Marcar el pedido como preparando, enviado y entregado.

## Problemas frecuentes

### Prisma no alcanza `localhost:5432`

```bash
brew services start postgresql@17
/opt/homebrew/opt/postgresql@17/bin/pg_isready -h localhost -p 5432
```

Después reinicia Next.js con `Ctrl + C` y `npm run dev`.

### Cambié Prisma y aparecen tipos antiguos

```bash
npm run db:generate
npx next typegen
npm run typecheck
```

### Playwright dice que Chromium no existe

```bash
npx playwright install chromium
```

### El puerto 3007 ya está ocupado

```bash
lsof -nP -iTCP:3007 -sTCP:LISTEN
```

Detén el proceso anterior desde su terminal con `Ctrl + C` antes de iniciar otro servidor.

## Antes de entregar cambios

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

No publiques `.env.local`, contraseñas, tokens, datos bancarios ni comprobantes.
