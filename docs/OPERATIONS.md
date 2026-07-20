# Operación y despliegue

## Promoción

1. Ejecutar lint, tipos, unitarias, E2E y build.
2. Ejecutar `npm run infra:synth` localmente y revisar el template.
3. Con la sesión AWS configurada, ejecutar `npm run infra:diff` y revisar los cambios.
4. Desplegar staging con tablas, bucket y secretos aislados.
5. Ejecutar smoke tests de compra, cotización, comprobante y aprobación.
6. Requerir aprobación manual antes de producción.
7. Desplegar aplicación independientemente de cambios destructivos de datos.

## Backups

- Habilitar point-in-time recovery en tablas DynamoDB críticas.
- Versionar el bucket privado de comprobantes y aplicar ciclo de vida.
- Ensayar restauración trimestralmente en una cuenta o prefijo aislado.

## Tareas programadas

- Cada 5 minutos: EventBridge Scheduler invoca la Lambda que expira cotizaciones y libera reservas.
- Si la ejecución falla, reintenta dos veces y envía el evento a una DLQ de SQS durante 14 días.
- DynamoDB TTL: carritos, sesiones e intentos de acceso vencidos.
- Diariamente: alertar por transferencias pendientes y stock bajo.

## Incidentes

- Rotar credenciales expuestas inmediatamente.
- No registrar tokens, direcciones, datos bancarios ni URLs prefirmadas.
- Alertar por errores 5xx, fallos de transacción, stock negativo y rechazos anómalos de login.
- Documentar rollback de aplicación y recuperación de DynamoDB/S3 antes de producción.

## Comandos de infraestructura

Validación local, sin acceso a AWS:

```bash
npm run infra:synth
npm test -- --run infra/test/dycosmetic-stack.test.ts
```

Los siguientes comandos requieren credenciales y no se usarán hasta preparar staging:

```bash
aws sts get-caller-identity
npx cdk bootstrap
npm run infra:diff
npm run infra:deploy:staging -- --parameters BudgetEmail=tu-correo@example.com -c siteUrl=https://staging.tu-dominio.com -c whatsappNumber=593999999999
```

El parámetro `BudgetEmail` recibe alertas al 80 % del gasto real y al 100 % del gasto pronosticado. El límite inicial es USD 5 para staging y USD 15 para producción; es una alerta, no un bloqueo automático del consumo.

## Primer administrador

La implementación puede verificarse sin AWS:

```bash
npm run admin:bootstrap -- --help
npm test -- --run tests/adminBootstrap.test.ts
```

Después de desplegar staging se ejecutará una sola vez siguiendo [ADMIN_BOOTSTRAP.md](ADMIN_BOOTSTRAP.md). La contraseña nunca se enviará como argumento o variable de entorno.
