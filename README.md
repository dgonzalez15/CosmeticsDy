\# DyCosmetic

Landing + catálogo (Next.js) con panel de administración y backend de inventario (FastAPI).

## Qué incluye

- **Landing**: `/`
- **Catálogo**: `/catalog`
- **Admin** (protegido con Basic Auth): `/admin`
- **API de productos** (Next Route Handlers): `/api/products`
- **Inventario (UI legacy)**: `/inventory`
- **Proxy al inventario (FastAPI)**: `/inventory-api/*`

## Persistencia de productos (¿dónde se guardan?)

El catálogo guarda productos en dos modos:

1) **Por defecto (sin DB):** archivo `data/products.json` (filesystem)
2) **Recomendado en producción:** **PostgreSQL** si configuras `DATABASE_URL`

Nota: en plataformas tipo Railway/Render, el filesystem puede ser efímero; por eso conviene Postgres.

## Requisitos

- Node.js 18+ (recomendado 20)
- Python 3.10+

## Ejecutar en local (recomendado)

En Windows, ejecuta este script desde **Git Bash** o **WSL**:

```bash
bash start-all.sh
```

Esto levanta:

- Next en `http://localhost:3007`
- FastAPI en `http://127.0.0.1:5000`

## Variables de entorno

Hay un ejemplo en `.env.example`.

- `ADMIN_USERNAME` / `ADMIN_PASSWORD`: requeridas para `POST/PUT/DELETE` en `/api/products`
- `DATABASE_URL`: habilita Postgres para productos
- `PGSSL=true`: recomendado si tu Postgres requiere SSL
- `PYTHON_BACKEND_URL`: URL del backend FastAPI (por defecto `http://127.0.0.1:5000`)

## Base de datos (PostgreSQL)

Crear la tabla:

```bash
psql "$DATABASE_URL" -f db/init.sql
```

Migrar datos desde `data/products.json` a Postgres (opcional):

```bash
npm run migrate:pg
```

## API de productos

- Público:
  - `GET /api/products`
  - `GET /api/products/:id`
- Protegido (Basic Auth):
  - `POST /api/products`
  - `PUT /api/products/:id`
  - `DELETE /api/products/:id`

## Inventario (FastAPI)

- Health check directo: `GET http://127.0.0.1:5000/api/ping`
- Health check vía Next: `GET http://localhost:3007/inventory-api/api/ping`

## Deploy (Docker / Railway)

El `Dockerfile` construye y sirve **Next.js** en el puerto `$PORT` y levanta **FastAPI** en el puerto interno `5000`.

Variables típicas en producción:

- `ADMIN_USERNAME` / `ADMIN_PASSWORD`
- `DATABASE_URL` (recomendado)
- `PGSSL=true` (si aplica)

Si necesitas que Next apunte a otro backend de inventario, configura `PYTHON_BACKEND_URL`.

## Documentación legacy

Se conserva documentación histórica en `docs/legacy/`.

Configura `DATABASE_URL` en Railway para usar Postgres.

### "relation 'products' does not exist"
Ejecuta `db/init.sql` en la consola Postgres de Railway.

### "/admin no pide contraseña"
Configura `ADMIN_USERNAME` y `ADMIN_PASSWORD` en variables de entorno.

## 📄 Licencia

MIT

## 👤 Autor

[dgonzalez15](https://github.com/dgonzalez15)
