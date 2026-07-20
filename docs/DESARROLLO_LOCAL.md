# Desarrollo local

## Primera instalación

```bash
cd /Users/dgonzalez15/Downloads/DG
npm ci
cp .env.example .env.local
npx playwright install chromium
```

Configura en `.env.local`:

```env
DATA_PROVIDER=memory
ADMIN_EMAIL=admin@local.test
ADMIN_BOOTSTRAP_PASSWORD=elige-una-clave-local-de-14-caracteres
BANK_TRANSFER_INSTRUCTIONS=Datos bancarios de prueba
NEXT_PUBLIC_SITE_URL=http://localhost:3007
```

No se necesita PostgreSQL, Prisma, Python, FastAPI ni Docker.

## Iniciar

```bash
npm run dev
```

- Tienda: http://localhost:3007
- Catálogo: http://localhost:3007/catalog
- Carrito: http://localhost:3007/cart
- Administración: http://localhost:3007/admin/login
- Inventario: http://localhost:3007/inventory
- Pedidos: http://localhost:3007/admin/orders

El proveedor `memory` restablece productos, pedidos y sesiones al reiniciar el servidor.

## Calidad

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

Prueba E2E visible:

```bash
npx playwright test tests/e2e/commerce-flow.spec.ts --headed
```

## Flujo manual

1. Inicia sesión en `/admin`.
2. Crea o publica un producto.
3. Agrégalo al carrito desde `/catalog`.
4. Completa `/checkout`.
5. Cotiza el envío en `/admin/orders`.
6. Solicita transferencia desde el seguimiento.
7. Adjunta un comprobante.
8. Aprueba la transferencia y avanza el envío.

## Problemas frecuentes

Si cambias rutas y TypeScript conserva tipos antiguos:

```bash
rm -rf .next
npx next typegen
npm run typecheck
```

Si falta Chromium:

```bash
npx playwright install chromium
```

Si el puerto está ocupado:

```bash
lsof -nP -iTCP:3007 -sTCP:LISTEN
```

Nunca publiques `.env.local`, tokens, datos bancarios ni comprobantes.
