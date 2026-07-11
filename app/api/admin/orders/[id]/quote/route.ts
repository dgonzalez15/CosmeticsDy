import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { prisma } from "../../../../../../lib/prisma";

const schema = z.object({ amountCents: z.number().int().min(0).max(1_000_000), note: z.string().trim().max(500).optional(), expiresInHours: z.number().int().min(1).max(168).default(48) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Cotización inválida" }, { status: 400 });
  const { id } = await params;
  try {
    const order = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({ where: { id }, include: { items: true } });
      if (!current || !["PENDING_QUOTE", "QUOTED"].includes(current.status)) throw new Error("INVALID_ORDER");
      if (!current.inventoryReserved) {
        for (const item of current.items) {
          const changed = await tx.$executeRaw`UPDATE "InventoryBalance" SET "reserved" = "reserved" + ${item.quantity}, "version" = "version" + 1 WHERE "productId" = ${item.productId} AND ("onHand" - "reserved") >= ${item.quantity}`;
          if (changed !== 1) throw new Error(`STOCK:${item.productName}`);
          await tx.inventoryMovement.create({ data: { productId: item.productId, type: "RESERVATION", quantity: item.quantity, idempotencyKey: `quote:${id}:${item.productId}`, reference: current.number } });
        }
      }
      const totalCents = current.subtotalCents + parsed.data.amountCents;
      await tx.shippingQuote.upsert({ where: { orderId: id }, update: { amountCents: parsed.data.amountCents, note: parsed.data.note, expiresAt: new Date(Date.now() + parsed.data.expiresInHours * 3_600_000), createdById: auth.session!.userId }, create: { orderId: id, amountCents: parsed.data.amountCents, note: parsed.data.note, expiresAt: new Date(Date.now() + parsed.data.expiresInHours * 3_600_000), createdById: auth.session!.userId } });
      return tx.order.update({ where: { id }, data: { shippingCents: parsed.data.amountCents, totalCents, quoteConfirmedAt: new Date(), inventoryReserved: true, status: "AWAITING_PAYMENT" }, include: { items: true, shippingQuote: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await audit("ORDER_QUOTED", "Order", id, auth.session!.userId, { shippingCents: parsed.data.amountCents });
    return NextResponse.json(order);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("STOCK:")) return NextResponse.json({ error: `Stock insuficiente para ${message.slice(6)}` }, { status: 409 });
    if (message === "INVALID_ORDER") return NextResponse.json({ error: "Pedido no encontrado o no cotizable" }, { status: 409 });
    console.error("[orders][quote]", error);
    return NextResponse.json({ error: "No se pudo cotizar" }, { status: 500 });
  }
}
