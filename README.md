# DyCosmetic Commerce

E-commerce para Ecuador con Next.js 16, PostgreSQL/Prisma, checkout invitado, inventario transaccional, cotización manual de envío, transferencia bancaria y un servicio FastAPI para Excel.

## Arquitectura

- Next.js en Vercel: storefront, carrito, pedidos y administración.
- PostgreSQL en Railway: fuente única de productos, stock, pedidos, pagos e inventario importado.
- FastAPI en Railway: importación/exportación Excel, accesible solamente mediante el proxy autenticado de Next.
- Transferencia bancaria: instrucciones configurables y aprobación manual desde administración.

El carrito usa una cookie anónima HttpOnly. Los clientes compran como invitados y conservan un token de consulta en `sessionStorage`. El administrador usa una sesión revocable, cookie HttpOnly y CSRF de doble envío.

## Requisitos

- Node.js 24 LTS
- Python 3.13
- PostgreSQL 17
- Docker únicamente para la base local, si se desea

## Arranque local

La referencia completa de comandos, URLs, pruebas visuales y solución de problemas está en [docs/DESARROLLO_LOCAL.md](docs/DESARROLLO_LOCAL.md).

```bash
cp .env.example .env.local
docker compose -f docker-compose.dev.yml up -d postgres
npm ci
set -a; source .env.local; set +a
npm run db:generate
npm run db:deploy
ADMIN_BOOTSTRAP_PASSWORD='una-clave-local-de-14-caracteres' npm run db:seed
npm run dev
```

En otra terminal:

```bash
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
set -a; source .env.local; set +a
uvicorn main:app --host 127.0.0.1 --port 5050 --reload
```

URLs:

- Tienda: http://localhost:3007
- Catálogo: http://localhost:3007/catalog
- Carrito: http://localhost:3007/cart
- Admin: http://localhost:3007/admin/login
- Inventario: http://localhost:3007/inventory

No uses los valores de ejemplo en un ambiente compartido. `DIRECT_URL` puede ser igual a `DATABASE_URL` localmente; en proveedores con pooler debe apuntar a la conexión directa.

## Comandos

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run db:migrate   # crear migración en desarrollo
npm run db:deploy    # aplicar migraciones existentes
npm run db:seed      # crear el admin inicial una sola vez
ruff check main.py tests/test_inventory.py
pytest
```

## Flujo operativo

1. El cliente agrega productos y envía el checkout sin pago.
2. El pedido queda `PENDING_QUOTE`.
3. El administrador fija el envío; PostgreSQL reserva el stock de forma atómica.
4. El pedido queda `AWAITING_PAYMENT` y muestra las instrucciones de transferencia.
5. El administrador verifica y aprueba la transferencia; el sistema descuenta el stock y registra movimientos idempotentes.

La reserva no se hace al agregar al carrito. Debe añadirse un trabajo programado que expire cotizaciones y libere reservas antes de producción.

## Transferencia bancaria

Configura `BANK_TRANSFER_INSTRUCTIONS` únicamente en las variables privadas de Vercel. El cliente verá esas instrucciones después de que el administrador cotice el envío. La transferencia permanece pendiente hasta que el administrador la verifique y pulse **Aprobar transferencia**.

## Deploy

- Vercel: conecta el repositorio, configura variables por ambiente y ejecuta `npm run db:deploy` desde un job controlado antes del deploy productivo.
- Railway: crea PostgreSQL y un servicio con `Dockerfile.inventory`; configura `DATABASE_URL`, `INVENTORY_SERVICE_TOKEN`, `CORS_ORIGINS` y `INVENTORY_MAX_UPLOAD_MB`.
- No ejecutes migraciones desde cada réplica al arrancar.

Consulta también [desarrollo local](docs/DESARROLLO_LOCAL.md), [operación y despliegue](docs/OPERATIONS.md) y [seguridad](docs/SECURITY.md).

La migración experimental sin PostgreSQL, Prisma, Python ni Excel se desarrolla exclusivamente en `feature/aws-serverless` y está documentada en [docs/AWS_SERVERLESS.md](docs/AWS_SERVERLESS.md).
