# Migración AWS Serverless

## Objetivo

Migrar DyCosmetic desde Next.js + Prisma/PostgreSQL + FastAPI a una arquitectura AWS serverless sin importación ni exportación Excel.

La rama de trabajo es `feature/aws-serverless`. La rama `feature/ecommerce-modernization` permanece como respaldo funcional hasta completar migración, pruebas y rollback.

## Alcance

Se conservan:

- storefront, catálogo, producto, carrito y checkout invitado;
- pedidos con cotización manual de envío;
- transferencia bancaria y revisión de comprobantes;
- administración de productos, inventario y pedidos;
- reservas y movimientos de inventario idempotentes;
- sesiones administrativas, CSRF, rate limiting y auditoría;
- pruebas unitarias y E2E.

Se retiran:

- FastAPI, pandas y todo el runtime Python;
- importación y exportación Excel;
- `/inventory` y `/inventory-api`;
- `InventorySheet`, `InventoryRow` e `ImportJob`;
- PostgreSQL, Prisma y migraciones SQL después de validar DynamoDB;
- almacenamiento binario de comprobantes dentro de la base.

El inventario se gestionará exclusivamente desde el panel administrativo y cada ajuste exigirá cantidad, motivo, idempotency key, fecha y administrador.

## Arquitectura objetivo

```text
Internet
  |
  v
CloudFront + ACM + Route 53
  |
  +-- S3: assets estáticos
  |
  +-- Lambda Web Adapter: Next.js 16 SSR + APIs
         |
         +-- DynamoDB: datos transaccionales
         +-- S3 privado: comprobantes
         +-- Secrets Manager: configuración sensible
         +-- CloudWatch/X-Ray: logs y trazas

EventBridge Scheduler
  +-- Lambda: expirar reservas, carritos y sesiones
```

No se usará Amplify SSR inicialmente porque la documentación oficial declara soporte administrado hasta Next.js 15. Next.js 16 se empaquetará como Lambda container con infraestructura declarada mediante AWS CDK.

## Persistencia DynamoDB

La primera implementación usará tablas separadas para reducir complejidad operativa:

| Tabla | Clave principal | Índices requeridos |
|---|---|---|
| Products | `id` (`PRODUCT#...` y bloqueo `SLUG#...`) | `active-name`, `category` cuando el volumen lo requiera |
| Inventory | `productId` | ninguno |
| InventoryMovements | `productId + createdAtId` | `idempotencyKey` |
| Operations | `idempotencyKey` | ninguno |
| Carts | `tokenHash` | TTL `expiresAtEpoch` |
| Orders | `id` | `number`, `status-createdAt`, `customerEmail` |
| Payments | `id` | `orderId`, `idempotencyKey` |
| AdminUsers | `email` | ninguno |
| AdminSessions | `tokenHash` | `userId`, TTL `expiresAtEpoch` |
| LoginAttempts | `identifierHash` | TTL `expiresAtEpoch` |
| AuditLogs | `id` | `entityType-entityId`, `createdAt` |

Los ítems, dirección y cotización forman parte del documento `Order` para recuperar un pedido consistentemente en una lectura.

La unicidad de cada URL de producto se garantiza con un ítem `SLUG#...` creado en la misma transacción que el producto. Los carritos vencidos se rechazan en la lectura aunque la eliminación asíncrona por TTL todavía no haya ocurrido.

## Reglas transaccionales

- Todos los precios se almacenan en centavos enteros.
- Ninguna reserva puede dejar `onHand - reserved < 0`.
- Cotizar utiliza `TransactWriteItems` para reservar stock, crear movimientos y cambiar el pedido.
- Aprobar pago utiliza una transacción para convertir reservas en ventas y actualizar pedido/pago.
- Cancelar o expirar libera reservas en una transacción idempotente.
- Cada comando sensible incluye una `idempotencyKey` única.
- Los comprobantes se guardan en S3; DynamoDB conserva únicamente metadata y object key.
- Las URLs de comprobantes son prefirmadas, privadas y de corta duración.

## Entornos

| Ambiente | Cuenta/región | Recursos |
|---|---|---|
| local | sin AWS | repositorios en memoria y pruebas |
| staging | AWS `us-east-1` | tablas/bucket/funciones separados |
| production | AWS `us-east-1` inicialmente | tablas/bucket/funciones separados |

Nunca se compartirán tablas, buckets, secretos o dominios entre staging y producción.

## Estrategia de migración

1. Crear tipos de dominio y contratos de repositorio sin dependencias AWS/Prisma.
2. Implementar repositorios en memoria para pruebas deterministas.
3. Implementar DynamoDB y S3 detrás de los mismos contratos.
4. Adaptar módulos en orden: productos, inventario, carrito, pedidos, pagos, sesiones y auditoría.
5. Crear CDK y validar `cdk synth` sin credenciales. ✅ Completado.
6. Ejecutar unitarias, concurrencia, build y E2E serverless local.
7. Iniciar sesión AWS, configurar presupuesto, ejecutar `cdk bootstrap` y desplegar staging.
8. Migrar únicamente los datos aprobados desde el backup PostgreSQL.
9. Ejecutar smoke/E2E contra staging.
10. Retirar Prisma, PostgreSQL, Python y Excel. ✅ Completado en `feature/aws-serverless`.

## Criterios antes de aprovisionar AWS

- `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` aprobados sin PostgreSQL.
- pruebas de stock concurrente e idempotencia aprobadas;
- pruebas de URLs S3 y validación de comprobantes aprobadas;
- `npm run infra:synth` genera CloudFormation sin cambios manuales; ✅
- IAM aplica mínimo privilegio;
- presupuesto y alarmas de facturación definidos en CDK o runbook;
- ningún secreto está versionado;
- rollback documentado.

## Comandos futuros

Estos comandos no se ejecutarán hasta concluir las pruebas locales:

```bash
aws configure sso
aws sts get-caller-identity
npx cdk bootstrap
npm run infra:diff
npm run infra:deploy:staging -- --parameters BudgetEmail=tu-correo@example.com -c siteUrl=https://staging.tu-dominio.com -c whatsappNumber=593999999999
```

## CDK implementado

Archivos principales:

- `infra/bin/dycosmetic.ts`: selecciona `staging` o `production`.
- `infra/lib/dycosmetic-stack.ts`: declara todos los recursos y permisos.
- `infra/functions/expire-reservations.ts`: libera reservas vencidas cada cinco minutos.
- `infra/test/dycosmetic-stack.test.ts`: valida seguridad y configuración del template.
- `Dockerfile.lambda`: empaqueta Next.js 16 con AWS Lambda Web Adapter 1.0.
- `scripts/bootstrap-admin.ts`: inicializa de forma interactiva el único administrador.

La URL de Lambda usa autenticación IAM y no queda expuesta directamente. CloudFront accede mediante Origin Access Control con firma SigV4. El bucket de comprobantes bloquea acceso público, exige TLS, cifra objetos y mantiene versiones. Producción retiene recursos y activa protección contra borrado; staging permite destruirlos deliberadamente para controlar costos.

La primera síntesis no crea nada en AWS:

```bash
npm ci
npm run infra:synth
```

El mecanismo seguro para inicializar el único administrador ya está implementado y probado, pero no se ejecutará hasta que staging exista. Antes del primer despliegue todavía falta documentar la configuración de dominio/certificado y preparar el seed inicial de catálogo.
