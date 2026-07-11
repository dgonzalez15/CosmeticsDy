import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createGuestOrder(cartId: string, input: { name: string; email: string; phone: string; notes?: string; address: { province: string; city: string; line1: string; line2?: string; reference?: string } }) {
  const lookupToken = randomBytes(24).toString("base64url");
  const number = `DY-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const order = await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.findUnique({ where: { id: cartId }, include: { items: { include: { product: { include: { inventory: true } } } } } });
    if (!cart?.items.length) throw new Error("EMPTY_CART");
    for (const item of cart.items) {
      const available = (item.product.inventory?.onHand || 0) - (item.product.inventory?.reserved || 0);
      if (!item.product.active || available < item.quantity) throw new Error(`STOCK:${item.product.name}`);
    }
    const subtotalCents = cart.items.reduce((sum, item) => sum + item.product.priceCents * item.quantity, 0);
    const created = await tx.order.create({ data: {
      number, lookupTokenHash: digest(lookupToken), customerName: input.name, customerEmail: input.email.toLowerCase(), customerPhone: input.phone, notes: input.notes, subtotalCents,
      address: { create: input.address },
      items: { create: cart.items.map((item) => ({ productId: item.productId, productName: item.product.name, unitPriceCents: item.product.priceCents, quantity: item.quantity })) },
    }, include: { items: true, address: true } });
    await tx.cartItem.deleteMany({ where: { cartId } });
    return created;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return { order, lookupToken };
}

export async function findGuestOrder(id: string, token: string) {
  return prisma.order.findFirst({ where: { id, lookupTokenHash: digest(token) }, include: { items: true, address: true, shippingQuote: true, payments: { include: { receipt: { select: { id: true, originalName: true, size: true, uploadedAt: true, reviewedAt: true, reviewNote: true } } } } } });
}
