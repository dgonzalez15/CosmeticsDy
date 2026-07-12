import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { findGuestOrder } from "../../../../../lib/orders";
import { repositories } from "../../../../../lib/repositories";

const schema = z.object({ lookupToken: z.string().min(20), method: z.literal("BANK_TRANSFER") });
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = schema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: "Método de pago no disponible" }, { status: 400 });
  const { id } = await params; const order = await findGuestOrder(id, parsed.data.lookupToken);
  if (!order || order.status !== "AWAITING_PAYMENT" || order.totalCents === null) return NextResponse.json({ error: "El pedido no está listo para pago" }, { status: 409 });
  const now = new Date().toISOString(); const payment = await repositories.payments.createTransfer({ id: randomUUID(), orderId: id, method: "BANK_TRANSFER", status: "PENDING", amountCents: order.totalCents, idempotencyKey: `order:${id}:BANK_TRANSFER`, createdAt: now, updatedAt: now });
  return NextResponse.json({ paymentId: payment.id, status: payment.status, hasReceipt: Boolean(payment.receipt), instructions: process.env.BANK_TRANSFER_INSTRUCTIONS || "Contacta a DyCosmetic para recibir los datos bancarios." }, { status: 201 });
}
