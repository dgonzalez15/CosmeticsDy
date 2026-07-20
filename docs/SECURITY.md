# Seguridad

- Secretos únicamente en AWS Secrets Manager/SSM o variables privadas del entorno.
- Solo `NEXT_PUBLIC_*` puede exponerse al navegador.
- Cookies administrativas HttpOnly, Secure y SameSite Strict.
- Mutaciones administrativas protegidas con sesión y CSRF.
- Contraseñas scrypt y mínimo recomendado de 14 caracteres.
- Bootstrap transaccional con bloqueo que impide crear un segundo administrador.
- Rate limiting de login con TTL.
- Comprobantes en S3 privado mediante URLs prefirmadas de corta duración.
- Verificación de tamaño, MIME y firma de archivos.
- Operaciones de stock y pago transaccionales e idempotentes.
- Logs sin correo, teléfono, dirección, tokens o URLs prefirmadas.

Antes de producción:

- Escanear secretos e historial Git y rotar cualquier credencial real.
- Activar CSP, HSTS, HTTPS, alarmas y CloudTrail.
- Aplicar mínimo privilegio a Lambda y al job de bootstrap.
- Configurar S3 Block Public Access, cifrado y ciclo de vida.
- Habilitar DynamoDB point-in-time recovery.
- Publicar privacidad, términos, envíos y devoluciones.
