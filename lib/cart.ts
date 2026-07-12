import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type { CartRecord } from "./domain/types";
import { repositories } from "./repositories";

const CART_COOKIE = "dy_cart";
const TTL_SECONDS = 30 * 24 * 60 * 60;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function getCart(create = false) {
  const store = await cookies();
  let token = store.get(CART_COOKIE)?.value;
  let cart = token ? await repositories.carts.getByTokenHash(hash(token)) : null;
  if (!cart && create) {
    token = randomBytes(32).toString("base64url");
    const now = new Date().toISOString();
    cart = { id: randomUUID(), tokenHash: hash(token), items: [], expiresAtEpoch: Math.floor(Date.now() / 1000) + TTL_SECONDS, createdAt: now, updatedAt: now };
    await repositories.carts.put(cart);
    store.set(CART_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TTL_SECONDS });
  }
  return cart;
}

export async function putCart(cart: CartRecord) {
  await repositories.carts.put({ ...cart, updatedAt: new Date().toISOString() });
}

export async function presentCart(cart: CartRecord) {
  const values = await Promise.all(cart.items.map(async ({ productId, quantity }) => {
    const product = await repositories.products.getById(productId);
    const inventory = await repositories.inventory.get(productId);
    if (!product?.active || !inventory) return null;
    return { id: product.id, slug: product.slug, name: product.name, image: product.image || "", priceCents: product.priceCents, quantity, available: inventory.available };
  }));
  const items = values.filter((item) => item !== null);
  return { items, subtotalCents: items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0), count: items.reduce((sum, item) => sum + item.quantity, 0) };
}
