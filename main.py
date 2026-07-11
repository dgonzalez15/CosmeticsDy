"""Servicio interno de importación/exportación de inventario persistido en PostgreSQL."""

from __future__ import annotations
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional
import io
import json
import logging
import os
import re
import secrets
import unicodedata
import uuid

import pandas as pd
import psycopg
from psycopg.rows import dict_row
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

app = FastAPI(
    title="DyCosmetic Inventory Service",
    version="2.0.0",
    docs_url=None if os.getenv("NODE_ENV") == "production" else "/docs",
)
logger = logging.getLogger("dycosmetic.inventory")
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
DATABASE_URL = os.getenv("DATABASE_URL", "")
SERVICE_TOKEN = os.getenv("INVENTORY_SERVICE_TOKEN", "")
MAX_UPLOAD_BYTES = int(os.getenv("INVENTORY_MAX_UPLOAD_MB", "12")) * 1024 * 1024
origins = [
    value.strip()
    for value in os.getenv("CORS_ORIGINS", "http://localhost:3007").split(",")
    if value.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["authorization", "content-type", "x-idempotency-key"],
)


def require_service(authorization: Optional[str] = Header(default=None)):
    if (
        not SERVICE_TOKEN
        or not authorization
        or not secrets.compare_digest(authorization, f"Bearer {SERVICE_TOKEN}")
    ):
        raise HTTPException(status_code=401, detail="Servicio no autorizado")


@contextmanager
def connection():
    if not DATABASE_URL:
        raise HTTPException(status_code=503, detail="DATABASE_URL no configurada")
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as conn:
        yield conn


def norm(value: Any) -> str:
    text = unicodedata.normalize("NFKD", str(value or ""))
    return (
        re.sub(
            r"\s+",
            " ",
            "".join(ch for ch in text if not unicodedata.combining(ch)).replace(
                "\u00a0", " "
            ),
        )
        .strip()
        .upper()
    )


def number(value: Any) -> float:
    if value is None or value == "":
        return 0.0
    if isinstance(value, (int, float, Decimal)):
        return float(value)
    text = re.sub(r"[^\d,.-]", "", str(value))
    if "," in text and "." in text:
        text = (
            text.replace(".", "").replace(",", ".")
            if text.rfind(",") > text.rfind(".")
            else text.replace(",", "")
        )
    elif "," in text:
        text = text.replace(",", ".")
    try:
        return float(text)
    except ValueError:
        return 0.0


def clean(value: Any):
    if pd.isna(value):
        return ""
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, (datetime, pd.Timestamp)):
        return value.isoformat()
    return value


def slugify(value: Any) -> str:
    value = norm(value).lower().replace(" ", "-")
    return (
        re.sub(r"[^a-z0-9-]", "", value).strip("-")[:80]
        or f"producto-{uuid.uuid4().hex[:8]}"
    )


def sync_catalog_row(conn, data: dict[str, Any], import_key: str):
    keys = {norm(key): key for key in data}
    name_key = keys.get("NOMBRE") or keys.get("PRODUCTO")
    stock_key = keys.get("STOCK") or keys.get("EXISTENCIA")
    if not name_key or not str(data.get(name_key, "")).strip():
        return
    name = str(data[name_key]).strip()
    slug = slugify(name)
    stock = max(0, int(number(data.get(stock_key, 0)))) if stock_key else 0
    price_key = keys.get("PRECIO PUBLICO") or keys.get("PRECIO")
    price_cents = (
        max(0, int(round(number(data.get(price_key, 0)) * 100))) if price_key else 0
    )
    existing = conn.execute(
        'SELECT p."id", b."onHand", b."reserved" FROM "Product" p LEFT JOIN "InventoryBalance" b ON b."productId"=p."id" WHERE p."slug"=%s',
        (slug,),
    ).fetchone()
    if existing and (existing["reserved"] or 0) > stock:
        raise HTTPException(
            409, f"El stock importado de {name} es menor que sus reservas"
        )
    product_id = existing["id"] if existing else f"prod_{uuid.uuid4().hex}"
    if existing:
        conn.execute(
            'UPDATE "Product" SET "name"=%s,"priceCents"=%s,"active"=true,"updatedAt"=NOW() WHERE "id"=%s',
            (name, price_cents, product_id),
        )
    else:
        conn.execute(
            'INSERT INTO "Product" ("id","slug","name","description","priceCents","active","createdAt","updatedAt") VALUES (%s,%s,%s,%s,%s,true,NOW(),NOW())',
            (product_id, slug, name, "", price_cents),
        )
    previous = int(existing["onHand"] or 0) if existing else 0
    conn.execute(
        'INSERT INTO "InventoryBalance" ("productId","onHand","reserved","reorderPoint","version","updatedAt") VALUES (%s,%s,0,0,0,NOW()) ON CONFLICT ("productId") DO UPDATE SET "onHand"=EXCLUDED."onHand","version"="InventoryBalance"."version"+1,"updatedAt"=NOW()',
        (product_id, stock),
    )
    movement_key = f"import:{import_key}:{slug}"
    conn.execute(
        'INSERT INTO "InventoryMovement" ("id","productId","type","quantity","idempotencyKey","reference","createdAt") VALUES (%s,%s,%s,%s,%s,%s,NOW()) ON CONFLICT ("idempotencyKey") DO NOTHING',
        (
            f"mov_{uuid.uuid4().hex}",
            product_id,
            "IMPORT",
            stock - previous,
            movement_key,
            import_key,
        ),
    )


def sheet_payload(conn, name: Optional[str] = None):
    where, params = ('WHERE s."name" = %s', (name,)) if name else ("", ())
    rows = conn.execute(
        f'SELECT s."id", s."name", s."columns", r."position", r."data" FROM "InventorySheet" s LEFT JOIN "InventoryRow" r ON r."sheetId"=s."id" {where} ORDER BY s."position", r."position"',
        params,
    ).fetchall()
    result: dict[str, dict[str, Any]] = {}
    for row in rows:
        entry = result.setdefault(
            row["name"], {"columns": row["columns"], "data": [], "total": 0}
        )
        if row["position"] is not None:
            entry["data"].append(
                {"id": row["position"] + 1, "sheet": row["name"], **row["data"]}
            )
            entry["total"] += 1
    return result


@app.get("/api/ping")
def ping():
    return {"ok": True}


@app.get("/healthz")
def healthz():
    with connection() as conn:
        conn.execute("SELECT 1")
    return {"ok": True, "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/upload", dependencies=[Depends(require_service)])
async def upload(
    file: UploadFile = File(...), idempotency_key: Optional[str] = Header(default=None)
):
    if not (file.filename or "").lower().endswith((".xlsx", ".xls")):
        raise HTTPException(400, "Solo se permiten archivos Excel")
    contents = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Archivo demasiado grande")
    key = idempotency_key or str(uuid.uuid4())
    try:
        workbook = pd.ExcelFile(io.BytesIO(contents))
    except Exception as exc:
        raise HTTPException(400, "Excel inválido o corrupto") from exc
    with connection() as conn:
        existing = conn.execute(
            'SELECT "status" FROM "ImportJob" WHERE "idempotencyKey"=%s', (key,)
        ).fetchone()
        if existing:
            return {"message": "Importación ya procesada", "status": existing["status"]}
        job_id = f"imp_{uuid.uuid4().hex}"
        conn.execute(
            'INSERT INTO "ImportJob" ("id","idempotencyKey","filename","status","createdAt") VALUES (%s,%s,%s,%s,NOW())',
            (job_id, key, file.filename or "inventory.xlsx", "PROCESSING"),
        )
        try:
            conn.execute('DELETE FROM "InventorySheet"')
            total = 0
            for sheet_position, sheet_name in enumerate(workbook.sheet_names):
                preview = pd.read_excel(
                    workbook, sheet_name=sheet_name, header=None, nrows=10
                )
                header = next(
                    (
                        i
                        for i in range(len(preview))
                        if len(preview.iloc[i].dropna()) >= 3
                        and all(
                            isinstance(v, str)
                            for v in preview.iloc[i].dropna().tolist()[:3]
                        )
                    ),
                    0,
                )
                frame = pd.read_excel(workbook, sheet_name=sheet_name, header=header)
                frame = frame.loc[
                    :, ~frame.columns.astype(str).str.contains("^Unnamed")
                ].reset_index(drop=True)
                sheet_id = f"sheet_{uuid.uuid4().hex}"
                columns = [str(column) for column in frame.columns]
                conn.execute(
                    'INSERT INTO "InventorySheet" ("id","name","position","columns","createdAt","updatedAt") VALUES (%s,%s,%s,%s::jsonb,NOW(),NOW())',
                    (sheet_id, str(sheet_name), sheet_position, json.dumps(columns)),
                )
                for position, (_, row) in enumerate(frame.iterrows()):
                    data = {str(column): clean(row[column]) for column in frame.columns}
                    conn.execute(
                        'INSERT INTO "InventoryRow" ("id","sheetId","position","data","createdAt","updatedAt") VALUES (%s,%s,%s,%s::jsonb,NOW(),NOW())',
                        (
                            f"row_{uuid.uuid4().hex}",
                            sheet_id,
                            position,
                            json.dumps(data, ensure_ascii=False),
                        ),
                    )
                    if norm(sheet_name) == "BASE":
                        sync_catalog_row(conn, data, key)
                    total += 1
            conn.execute(
                'UPDATE "ImportJob" SET "status"=%s,"rowsProcessed"=%s,"completedAt"=NOW() WHERE "id"=%s',
                ("SUCCEEDED", total, job_id),
            )
            return {
                "message": "Archivo importado",
                "rows": total,
                "sheets": sheet_payload(conn),
            }
        except Exception as exc:
            logger.exception("Fallo importando Excel")
            raise HTTPException(500, "No se pudo importar el inventario") from exc


@app.get("/sheets", dependencies=[Depends(require_service)])
def sheets():
    with connection() as conn:
        return sheet_payload(conn)


@app.get("/sheets/{sheet_name}", dependencies=[Depends(require_service)])
def get_sheet(sheet_name: str):
    with connection() as conn:
        data = sheet_payload(conn, sheet_name)
    if sheet_name not in data:
        raise HTTPException(404, "Hoja no encontrada")
    return {"sheet": sheet_name, **data[sheet_name]}


@app.put("/sheets/{sheet_name}/row/{row_id}", dependencies=[Depends(require_service)])
def update_row(sheet_name: str, row_id: int, row_data: dict[str, Any]):
    with connection() as conn:
        row = conn.execute(
            'SELECT r."id",r."data",s."id" AS "sheetId" FROM "InventoryRow" r JOIN "InventorySheet" s ON s."id"=r."sheetId" WHERE s."name"=%s AND r."position"=%s FOR UPDATE',
            (sheet_name, row_id - 1),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Fila no encontrada")
        updated = {
            **row["data"],
            **{
                key: value
                for key, value in row_data.items()
                if key not in {"id", "sheet"}
            },
        }
        if norm(sheet_name) == "BASE":
            stock_key = next((key for key in updated if norm(key) == "STOCK"), None)
            output_key = next(
                (key for key in updated if norm(key) in {"SALIDA", "SALIDAS"}), None
            )
            if stock_key and output_key:
                old_output, new_output = (
                    number(row["data"].get(output_key)),
                    number(updated.get(output_key)),
                )
                delta = new_output - old_output
                current_stock = number(row["data"].get(stock_key))
                if delta > current_stock:
                    raise HTTPException(409, "Stock insuficiente")
                updated[stock_key] = current_stock - delta
        conn.execute(
            'UPDATE "InventoryRow" SET "data"=%s::jsonb,"updatedAt"=NOW() WHERE "id"=%s',
            (json.dumps(updated, ensure_ascii=False), row["id"]),
        )
        return {"id": row_id, "sheet": sheet_name, **updated}


@app.post("/sheets/{sheet_name}/row", dependencies=[Depends(require_service)])
def add_row(sheet_name: str, row_data: dict[str, Any]):
    with connection() as conn:
        sheet = conn.execute(
            'SELECT "id","columns" FROM "InventorySheet" WHERE "name"=%s', (sheet_name,)
        ).fetchone()
        if not sheet:
            raise HTTPException(404, "Hoja no encontrada")
        position = conn.execute(
            'SELECT COALESCE(MAX("position"),-1)+1 AS next FROM "InventoryRow" WHERE "sheetId"=%s',
            (sheet["id"],),
        ).fetchone()["next"]
        data = {column: row_data.get(column, "") for column in sheet["columns"]}
        conn.execute(
            'INSERT INTO "InventoryRow" ("id","sheetId","position","data","createdAt","updatedAt") VALUES (%s,%s,%s,%s::jsonb,NOW(),NOW())',
            (
                f"row_{uuid.uuid4().hex}",
                sheet["id"],
                position,
                json.dumps(data, ensure_ascii=False),
            ),
        )
        return {"id": position + 1, "sheet": sheet_name, **data}


@app.delete(
    "/sheets/{sheet_name}/row/{row_id}", dependencies=[Depends(require_service)]
)
def delete_row(sheet_name: str, row_id: int):
    with connection() as conn:
        result = conn.execute(
            'DELETE FROM "InventoryRow" r USING "InventorySheet" s WHERE r."sheetId"=s."id" AND s."name"=%s AND r."position"=%s',
            (sheet_name, row_id - 1),
        )
        if result.rowcount != 1:
            raise HTTPException(404, "Fila no encontrada")
    return {"message": "Fila eliminada"}


@app.get("/export", dependencies=[Depends(require_service)])
def export():
    with connection() as conn:
        data = sheet_payload(conn)
    if not data:
        raise HTTPException(404, "No hay datos para exportar")
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        for name, sheet in data.items():
            records = [
                {key: value for key, value in row.items() if key not in {"id", "sheet"}}
                for row in sheet["data"]
            ]
            pd.DataFrame(records, columns=sheet["columns"]).to_excel(
                writer, sheet_name=name[:31], index=False
            )
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="DyCosmetic_{datetime.now():%Y%m%d_%H%M%S}.xlsx"'
        },
    )
