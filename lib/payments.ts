import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function markPaymentSucceeded(paymentId: string, eventId: string, eventType: string, payload: Prisma.InputJsonValue) {
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.paymentEvent.findUnique({ where: { providerEventId: eventId } });
    if (duplicate) return tx.payment.findUnique({ where: { id: paymentId } });
    const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { order: { include: { items: true } } } });
    if (!payment) throw new Error("PAYMENT_NOT_FOUND");
    await tx.paymentEvent.create({ data: { paymentId, providerEventId: eventId, eventType, payload } });
    if (payment.status === "SUCCEEDED") return payment;
    for (const item of payment.order.items) {
      const changed = await tx.$executeRaw`UPDATE "InventoryBalance" SET "onHand" = "onHand" - ${item.quantity}, "reserved" = "reserved" - ${item.quantity}, "version" = "version" + 1 WHERE "productId" = ${item.productId} AND "reserved" >= ${item.quantity} AND "onHand" >= ${item.quantity}`;
      if (changed !== 1) throw new Error(`INVENTORY:${item.productName}`);
      await tx.inventoryMovement.create({ data: { productId: item.productId, type: "SALE", quantity: -item.quantity, idempotencyKey: `payment:${paymentId}:${item.productId}`, reference: payment.order.number } });
    }
    await tx.order.update({ where: { id: payment.orderId }, data: { status: "PAID", inventoryReserved: false } });
    return tx.payment.update({ where: { id: paymentId }, data: { status: "SUCCEEDED" } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
