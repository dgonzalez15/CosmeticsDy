# Operación y despliegue

## Promoción

1. Ejecutar lint, tipos, unitarias, E2E y build.
2. Ejecutar `cdk diff` y revisar cambios de infraestructura.
3. Desplegar staging con tablas, bucket y secretos aislados.
4. Ejecutar smoke tests de compra, cotización, comprobante y aprobación.
5. Requerir aprobación manual antes de producción.
6. Desplegar aplicación independientemente de cambios destructivos de datos.

## Backups

- Habilitar point-in-time recovery en tablas DynamoDB críticas.
- Versionar el bucket privado de comprobantes y aplicar ciclo de vida.
- Ensayar restauración trimestralmente en una cuenta o prefijo aislado.

## Tareas programadas

- Cada 15 minutos: expirar cotizaciones y liberar reservas.
- DynamoDB TTL: carritos, sesiones e intentos de acceso vencidos.
- Diariamente: alertar por transferencias pendientes y stock bajo.

## Incidentes

- Rotar credenciales expuestas inmediatamente.
- No registrar tokens, direcciones, datos bancarios ni URLs prefirmadas.
- Alertar por errores 5xx, fallos de transacción, stock negativo y rechazos anómalos de login.
- Documentar rollback de aplicación y recuperación de DynamoDB/S3 antes de producción.
