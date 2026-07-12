import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { findGuestOrder } from "../../../../../../../lib/orders";
import { repositories } from "../../../../../../../lib/repositories";
import { MAX_RECEIPT_BYTES, RECEIPT_TYPES } from "../../../../../../../lib/receiptValidation";

const schema = z.object({ originalName: z.string().trim().min(1).max(180), mimeType: z.enum(RECEIPT_TYPES), size: z.number().int().min(1).max(MAX_RECEIPT_BYTES) });
const confirmation = schema.extend({ objectKey: z.string().min(20).max(500) });
async function authorized(id: string, paymentId: string, token: string) { const order = token ? await findGuestOrder(id, token) : null; const payment = order?.payments.find((value) => value.id === paymentId && value.method === "BANK_TRANSFER"); return order?.status === "AWAITING_PAYMENT" && payment && ["PENDING", "FAILED"].includes(payment.status) ? payment : null; }

export async function POST(request: Request, { params }: { params: Promise<{ id: string; paymentId: string }> }) {
  const { id, paymentId } = await params; if (!await authorized(id, paymentId, request.headers.get("x-order-token") || "")) return NextResponse.json({ error: "No se puede adjuntar un comprobante a este pago" }, { status: 409 });
  const parsed = schema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: "Archivo de comprobante inválido" }, { status: 400 });
  return NextResponse.json(await repositories.receipts.createUpload({ paymentId, ...parsed.data }), { status: 201 });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; paymentId: string }> }) {
  const { id, paymentId } = await params; if (!await authorized(id, paymentId, request.headers.get("x-order-token") || "")) return NextResponse.json({ error: "No se puede confirmar este comprobante" }, { status: 409 });
  const parsed = confirmation.safeParse(await request.json().catch(() => null)); if (!parsed.success || !parsed.data.objectKey.startsWith(`receipts/${paymentId}/`)) return NextResponse.json({ error: "Confirmación de comprobante inválida" }, { status: 400 });
  if (!await repositories.receipts.verify(parsed.data.objectKey, { mimeType: parsed.data.mimeType, size: parsed.data.size })) return NextResponse.json({ error: "El archivo no se cargó correctamente" }, { status: 409 });
  const receipt = { id: randomUUID(), objectKey: parsed.data.objectKey, originalName: parsed.data.originalName, mimeType: parsed.data.mimeType, size: parsed.data.size, uploadedAt: new Date().toISOString() };
  await repositories.payments.attachReceipt(paymentId, receipt); return NextResponse.json(receipt, { status: 201 });
}
