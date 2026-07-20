# DyCosmetic Commerce

E-commerce serverless para Ecuador con Next.js 16, checkout invitado, inventario transaccional, cotización manual de envío y transferencia bancaria con comprobante privado.

## Arquitectura actual

- Next.js 16: tienda, APIs y administración.
- Repositorios intercambiables mediante `DATA_PROVIDER`.
- Memoria: desarrollo y pruebas sin servicios externos.
- DynamoDB: productos, inventario, carritos, pedidos, pagos, sesiones y auditoría en AWS.
- S3 privado: comprobantes mediante URLs prefirmadas.
- Transferencia bancaria: aprobación manual desde administración.
- Sin Excel ni FastAPI.

La arquitectura AWS completa está en [docs/AWS_SERVERLESS.md](docs/AWS_SERVERLESS.md).

## Requisitos locales

- Node.js 24 LTS.
- npm.
- No se necesita PostgreSQL, Python ni Docker.

## Arranque local

```bash
npm ci
cp .env.example .env.local
```

Configura como mínimo en `.env.local`:

```env
DATA_PROVIDER=memory
ADMIN_EMAIL=admin@local.test
ADMIN_BOOTSTRAP_PASSWORD=elige-una-clave-local-de-14-caracteres
BANK_TRANSFER_INSTRUCTIONS=Configura aquí los datos bancarios de prueba.
NEXT_PUBLIC_SITE_URL=http://localhost:3007
```

Luego ejecuta:

```bash
npm run dev
```

URLs principales:

- Tienda: http://localhost:3007
- Catálogo: http://localhost:3007/catalog
- Carrito: http://localhost:3007/cart
- Administración: http://localhost:3007/admin/login
- Inventario nativo: http://localhost:3007/inventory
- Pedidos: http://localhost:3007/admin/orders

Los datos en memoria se restablecen al reiniciar el servidor. Nunca subas `.env.local` a Git.

## Calidad

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

## Flujo operativo

1. El cliente agrega productos y crea un pedido invitado.
2. El pedido queda `PENDING_QUOTE`.
3. El administrador fija el envío y el inventario se reserva atómicamente.
4. El pedido cambia a `AWAITING_PAYMENT`.
5. El cliente solicita transferencia y carga un comprobante privado.
6. El administrador aprueba la transferencia.
7. La reserva se convierte en venta y el pedido cambia a `PAID`.
8. El pedido avanza por preparación, envío y entrega.

Las operaciones de stock, cotización y aprobación son idempotentes. Las cotizaciones vencidas liberan la reserva mediante el endpoint protegido de cron.

## AWS

Las variables `DYNAMODB_*` y `RECEIPTS_BUCKET` se utilizarán cuando `DATA_PROVIDER=dynamodb`. Development, staging y production deben usar recursos y secretos separados. El aprovisionamiento se realizará con AWS CDK después de terminar las pruebas locales.

Consulta también [arquitectura serverless](docs/AWS_SERVERLESS.md), [operación](docs/OPERATIONS.md) y [seguridad](docs/SECURITY.md).
