import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { CartRecord, OrderRecord, PaymentRecord } from "./domain/types";
import { repositories } from "./repositories";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const ecuadorDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(date).replaceAll("-", "");
const safeEqual = (left: string, right: string) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
};

export async function createGuestOrder(cart: CartRecord, input: { name: string; email: string; phone: string; notes?: string; address: { province: string; city: string; line1: string; line2?: string; reference?: string } }) {
  if (!cart.items.length) throw new Error("EMPTY_CART");
  const resolved = await Promise.all(cart.items.map(async (item) => {
    const product = await repositories.products.getById(item.productId);
    const inventory = await repositories.inventory.get(item.productId);
    if (!product?.active || !inventory || inventory.available < item.quantity) throw new Error(`STOCK:${product?.name || item.productId}`);
    return { id: randomUUID(), productId: product.id, productName: product.name, unitPriceCents: product.priceCents, quantity: item.quantity };
  }));
  const lookupToken = randomBytes(24).toString("base64url");
  const createdAt = new Date();
  const now = createdAt.toISOString();
  const order: OrderRecord = {
    id: randomUUID(),
    number: `DY-${ecuadorDate(createdAt)}-${randomBytes(3).toString("hex").toUpperCase()}`,
    lookupTokenHash: digest(lookupToken),
    status: "PENDING_QUOTE",
    customerName: input.name,
    customerEmail: input.email.toLowerCase(),
    customerPhone: input.phone,
    currency: "USD",
    subtotalCents: resolved.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0),
    inventoryReserved: false,
    notes: input.notes,
    address: input.address,
    items: resolved,
    createdAt: now,
    updatedAt: now,
  };
  return { order: await repositories.orders.create(order), lookupToken };
}

export async function findGuestOrder(id: string, token: string) {
  const order = await repositories.orders.getById(id);
  if (!order || !safeEqual(order.lookupTokenHash, digest(token))) return null;
  const response = { ...order } as Partial<OrderRecord>;
  delete response.lookupTokenHash;
  const payments: PaymentRecord[] = await repositories.payments.getByOrder(id);
  return { ...response, shippingCents: order.shippingCents ?? null, totalCents: order.totalCents ?? null, payments };
}
