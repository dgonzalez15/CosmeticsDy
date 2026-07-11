# Seguridad

- Secretos únicamente en Vercel/Railway; nunca en variables `NEXT_PUBLIC_*` salvo identificadores públicos.
- Administrador inicial creado mediante seed y contraseña de al menos 14 caracteres; retirar `ADMIN_BOOTSTRAP_PASSWORD` después.
- Cookies de sesión HttpOnly, Secure y SameSite Strict; mutaciones administrativas requieren CSRF.
- FastAPI exige `INVENTORY_SERVICE_TOKEN` y no debe exponerse directamente al navegador.
- La aprobación manual de transferencias requiere sesión administrativa y token CSRF.
- Ejecutar `npm audit`, escaneo de secretos y revisión de dependencias en CI.

Antes de producción:

- Programar limpieza diaria de registros antiguos de rate limiting y sesiones.
- Configurar Sentry y redactar correo, teléfono, direcciones, tokens y payloads de pago.
- Eliminar `'unsafe-inline'` de CSP usando nonces antes de producción.
- Publicar privacidad, términos, envíos, devoluciones y canal de atención.
- Revisar el historial Git y rotar cualquier credencial que haya sido real, aunque ya se haya eliminado.
