# Operación y despliegue

## Promoción

1. Ejecutar CI contra PostgreSQL efímero.
2. Desplegar y verificar staging con datos bancarios de prueba.
3. Crear backup de producción.
4. Ejecutar `npm run db:deploy` una sola vez.
5. Desplegar FastAPI Railway y Next.js Vercel.
6. Verificar `/`, `/catalog`, carrito, login, creación de pedido, cotización y aprobación de transferencia.

## Rollback

- Revertir aplicación desde Vercel/Railway sin revertir migraciones compatibles hacia adelante.
- No borrar columnas ni enums en la misma versión que deja de usarlos.
- Si una migración falla, detener el despliegue y restaurar el backup antes de reintentar.

## Backups e incidentes

- Backup diario y retención mínima de 30 días en Railway.
- Ensayo de restauración mensual en un proyecto aislado.
- Rotar inmediatamente `SESSION_SECRET`, token de inventario o datos bancarios si aparecen en logs o Git.
- Alertar por errores 5xx, reservas antiguas, stock negativo y backups fallidos.

## Tareas programadas requeridas

- Cada 15 minutos: expirar cotizaciones vencidas y liberar reservas con movimientos `RELEASE` idempotentes.
- Diariamente: eliminar carritos y sesiones expirados.
- Diariamente: revisar transferencias pendientes de verificación.
