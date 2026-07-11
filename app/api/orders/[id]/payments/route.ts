import { NextResponse } from "next/server";
import { z } from "zod";
import { findGuestOrder } from "../../../../../lib/orders";
import { prisma } from "../../../../../lib/prisma";

const schema = z.object({ lookupToken: z.string().min(20), method: z.literal("BANK_TRANSFER") });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Método de pago no disponible" }, { status: 400 });

  const { id } = await params;
  const order = await findGuestOrder(id, parsed.data.lookupToken);
  if (!order || order.status !== "AWAITING_PAYMENT" || order.totalCents === null) {
    return NextResponse.json({ error: "El pedido no está listo para pago" }, { status: 409 });
  }

  const idempotencyKey = `order:${id}:BANK_TRANSFER`;
  const payment = await prisma.payment.upsert({
    where: { idempotencyKey },
    update: { amountCents: order.totalCents, status: "PENDING" },
    create: { orderId: id, method: "BANK_TRANSFER", amountCents: order.totalCents, idempotencyKey },
  });

  return NextResponse.json(
    {
      paymentId: payment.id,
      status: payment.status,
      hasReceipt: Boolean(await prisma.paymentReceipt.findUnique({ where: { paymentId: payment.id }, select: { id: true } })),
      instructions: process.env.BANK_TRANSFER_INSTRUCTIONS || "Contacta a DyCosmetic para recibir los datos bancarios.",
    },
    { status: payment.createdAt.getTime() === payment.updatedAt.getTime() ? 201 : 200 },
  );
}
