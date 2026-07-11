import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { prisma } from "../../../../../../lib/prisma";

const schema = z.object({ status: z.enum(["PROCESSING", "SHIPPED", "COMPLETED", "CANCELLED"]) });
const transitions: Record<string, string[]> = {
  PENDING_QUOTE: ["CANCELLED"],
  AWAITING_PAYMENT: ["CANCELLED"],
  PAID: ["PROCESSING"],
  PROCESSING: ["SHIPPED"],
  SHIPPED: ["COMPLETED"],
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
  const { id } = await params;

  try {
    const order = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({ where: { id }, include: { items: true } });
      if (!current || !transitions[current.status]?.includes(parsed.data.status)) throw new Error("INVALID_TRANSITION");

      if (parsed.data.status === "CANCELLED" && current.inventoryReserved) {
        for (const item of current.items) {
          const changed = await tx.inventoryBalance.updateMany({ where: { productId: item.productId, reserved: { gte: item.quantity } }, data: { reserved: { decrement: item.quantity }, version: { increment: 1 } } });
          if (changed.count !== 1) throw new Error("INVENTORY_RELEASE");
          await tx.inventoryMovement.create({ data: { productId: item.productId, type: "RELEASE", quantity: -item.quantity, idempotencyKey: `cancel:${id}:${item.productId}`, reference: current.number } });
        }
        await tx.payment.updateMany({ where: { orderId: id, status: "PENDING" }, data: { status: "CANCELLED" } });
      }

      return tx.order.update({ where: { id }, data: { status: parsed.data.status, inventoryReserved: parsed.data.status === "CANCELLED" ? false : current.inventoryReserved } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await audit("ORDER_STATUS_CHANGED", "Order", id, auth.session!.userId, { status: parsed.data.status });
    return NextResponse.json(order);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVALID_TRANSITION") return NextResponse.json({ error: "Ese cambio de estado no está permitido" }, { status: 409 });
    console.error("[orders][status]", error);
    return NextResponse.json({ error: "No se pudo actualizar el pedido" }, { status: 500 });
  }
}
