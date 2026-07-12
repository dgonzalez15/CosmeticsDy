import { NextResponse } from "next/server";
import { requireAdmin } from "../../../lib/auth";
import { repositories } from "../../../lib/repositories";
import { MemoryReceiptStorage } from "../../../lib/storage/memoryReceiptStorage";
import { MAX_RECEIPT_BYTES } from "../../../lib/receiptValidation";

function storage() { return repositories.receipts instanceof MemoryReceiptStorage ? repositories.receipts : null; }
export async function PUT(request: Request) { const target = storage(); const key = new URL(request.url).searchParams.get("key") || ""; const declared = Number(request.headers.get("content-length") || 0); if (!target || !key.startsWith("receipts/")) return NextResponse.json({ error: "Carga no disponible" }, { status: 404 }); if (declared > MAX_RECEIPT_BYTES) return NextResponse.json({ error: "Archivo demasiado grande" }, { status: 413 }); const data = new Uint8Array(await request.arrayBuffer()); if (data.byteLength > MAX_RECEIPT_BYTES) return NextResponse.json({ error: "Archivo demasiado grande" }, { status: 413 }); try { await target.put(key, data, request.headers.get("content-type") || ""); return new NextResponse(null, { status: 204 }); } catch { return NextResponse.json({ error: "Carga inválida" }, { status: 400 }); } }
export async function GET(request: Request) { const auth = await requireAdmin(); if (auth.response) return auth.response; const target = storage(); const value = target?.get(new URL(request.url).searchParams.get("key") || ""); if (!value) return NextResponse.json({ error: "Comprobante no encontrado" }, { status: 404 }); return new NextResponse(value.data as BodyInit, { headers: { "content-type": value.mimeType, "content-length": String(value.size), "cache-control": "private, no-store", "x-content-type-options": "nosniff" } }); }
