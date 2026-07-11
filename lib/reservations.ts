import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function expireReservations() {
  const expired = await prisma.order.findMany({ where: { status: "AWAITING_PAYMENT", inventoryReserved: true, shippingQuote: { expiresAt: { lt: new Date() } } }, include: { items: true } });
  let count = 0;
  for (const order of expired) {
    await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({ where: { id: order.id } });
      if (!current?.inventoryReserved || current.status !== "AWAITING_PAYMENT") return;
      for (const item of order.items) {
        await tx.inventoryBalance.update({ where: { productId: item.productId }, data: { reserved: { decrement: item.quantity }, version: { increment: 1 } } });
        await tx.inventoryMovement.create({ data: { productId: item.productId, type: "RELEASE", quantity: -item.quantity, idempotencyKey: `expire:${order.id}:${item.productId}`, reference: order.number } });
      }
      await tx.order.update({ where: { id: order.id }, data: { inventoryReserved: false, status: "EXPIRED" } });
      count++;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
  return count;
}
