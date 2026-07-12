import { NextResponse } from "next/server";
import { z } from "zod";
import { getCart, presentCart, putCart } from "../../../lib/cart";
import { repositories } from "../../../lib/repositories";

const itemSchema = z.object({ productId: z.string().min(3).max(128), quantity: z.number().int().min(1).max(99) });

export async function GET() {
  const cart = await getCart(true);
  return NextResponse.json(await presentCart(cart!));
}

export async function POST(request: Request) {
  const parsed = itemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Producto o cantidad inválidos" }, { status: 400 });
  const product = await repositories.products.getById(parsed.data.productId);
  const inventory = await repositories.inventory.get(parsed.data.productId);
  const available = inventory?.available || 0;
  if (!product?.active || available < parsed.data.quantity) return NextResponse.json({ error: "Stock insuficiente" }, { status: 409 });
  const cart = await getCart(true);
  const items = cart!.items.filter((item) => item.productId !== product.id);
  items.push({ productId: product.id, quantity: parsed.data.quantity });
  await putCart({ ...cart!, items });
  return GET();
}

export async function DELETE(request: Request) {
  const productId = new URL(request.url).searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId requerido" }, { status: 400 });
  const cart = await getCart();
  if (cart) await putCart({ ...cart, items: cart.items.filter((item) => item.productId !== productId) });
  return cart ? GET() : NextResponse.json({ items: [], subtotalCents: 0, count: 0 });
}
