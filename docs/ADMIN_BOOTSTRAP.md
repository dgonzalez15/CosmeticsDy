# Bootstrap del administrador

## Estado actual

El mecanismo está implementado y probado localmente, pero todavía no se ha ejecutado contra AWS. No crea tablas ni despliega infraestructura: únicamente insertará el primer administrador cuando la tabla DynamoDB de staging ya exista y el operador decida ejecutarlo.

## Garantías

- La contraseña nunca se recibe como argumento, por lo que no queda en el historial de la terminal.
- La entrada se oculta mientras se escribe y se solicita dos veces.
- Exige al menos 14 caracteres, mayúscula, minúscula, número y símbolo.
- Solo persiste un hash `scrypt` con salt aleatorio.
- Una transacción DynamoDB crea el usuario y un bloqueo de administrador único.
- Si el bloqueo ya existe, no se modifica ningún dato ni se crea un segundo administrador.
- El comando muestra región, tabla y correo y exige escribir `CREAR` antes de modificar datos.

## Validación local sin AWS

```bash
npm run admin:bootstrap -- --help
npm test -- --run tests/adminBootstrap.test.ts
```

Estos comandos no acceden a AWS. Las pruebas utilizan un cliente simulado y verifican validación, hash, normalización del correo, transacción y prevención de duplicados.

## Ejecución futura en staging

Solo después de desplegar y verificar la tabla de staging:

```bash
aws sts get-caller-identity
npm run admin:bootstrap -- \
  --email administrador@tu-dominio.com \
  --table dycosmetic-staging-admin-users \
  --region us-east-1
```

El comando solicitará confirmación y contraseña de forma interactiva. No se debe colocar la contraseña en `.env.local`, GitHub, documentación, capturas ni parámetros de terminal.

La identidad AWS que ejecute el bootstrap debe tener únicamente `dynamodb:TransactWriteItems` sobre la tabla `AdminUsers` del ambiente correspondiente.

## Recuperación

La recuperación o rotación de contraseña no reutilizará el bootstrap. Se implementará como una operación administrativa separada, auditada y explícita antes de producción.
