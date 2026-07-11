import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

const CART_COOKIE = "dy_cart";
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function getCart(create = false) {
  const store = await cookies();
  let token = store.get(CART_COOKIE)?.value;
  let cart = token ? await prisma.cart.findFirst({ where: { tokenHash: hash(token), expiresAt: { gt: new Date() } }, include: { items: { include: { product: { include: { images: { orderBy: { position: "asc" }, take: 1 }, inventory: true } } } } } }) : null;
  if (!cart && create) {
    token = randomBytes(32).toString("base64url");
    cart = await prisma.cart.create({ data: { tokenHash: hash(token), expiresAt: new Date(Date.now() + TTL_MS) }, include: { items: { include: { product: { include: { images: { orderBy: { position: "asc" }, take: 1 }, inventory: true } } } } } });
    store.set(CART_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TTL_MS / 1000 });
  }
  return cart;
}

export function presentCart(cart: NonNullable<Awaited<ReturnType<typeof getCart>>>) {
  const items = cart.items.map(({ product, quantity }) => ({ id: product.id, slug: product.slug, name: product.name, image: product.images[0]?.url || "", priceCents: product.priceCents, quantity, available: Math.max(0, (product.inventory?.onHand || 0) - (product.inventory?.reserved || 0)) }));
  return { items, subtotalCents: items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0), count: items.reduce((sum, item) => sum + item.quantity, 0) };
}
