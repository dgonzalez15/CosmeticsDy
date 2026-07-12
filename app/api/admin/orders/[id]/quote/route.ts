import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { repositories } from "../../../../../../lib/repositories";

const schema = z.object({ amountCents: z.number().int().min(0).max(1_000_000), note: z.string().trim().max(500).optional(), expiresInHours: z.number().int().min(1).max(168).default(48) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Cotización inválida" }, { status: 400 });
  const { id } = await params;
  try {
    const order = await repositories.orders.quoteAndReserve({ orderId: id, shippingCents: parsed.data.amountCents, note: parsed.data.note, expiresAt: new Date(Date.now() + parsed.data.expiresInHours * 3_600_000).toISOString(), adminUserId: auth.session!.userId, idempotencyKey: `quote:${id}` });
    await audit("ORDER_QUOTED", "Order", id, auth.session!.userId, { shippingCents: parsed.data.amountCents });
    return NextResponse.json(order);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INSUFFICIENT_STOCK") return NextResponse.json({ error: "Stock insuficiente para completar el pedido" }, { status: 409 });
    if (["INVALID_ORDER", "ORDER_NOT_FOUND"].includes(message)) return NextResponse.json({ error: "Pedido no encontrado o no cotizable" }, { status: 409 });
    console.error("[orders][quote]", error); return NextResponse.json({ error: "No se pudo cotizar" }, { status: 500 });
  }
}
