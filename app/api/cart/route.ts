import { NextResponse } from "next/server";
import { z } from "zod";
import { getCart, presentCart } from "../../../lib/cart";
import { prisma } from "../../../lib/prisma";

const itemSchema = z.object({ productId: z.string().min(3).max(128), quantity: z.number().int().min(1).max(99) });

export async function GET() {
  const cart = await getCart(true);
  return NextResponse.json(presentCart(cart!));
}

export async function POST(request: Request) {
  const parsed = itemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Producto o cantidad inválidos" }, { status: 400 });
  const product = await prisma.product.findUnique({ where: { id: parsed.data.productId }, include: { inventory: true } });
  const available = Math.max(0, (product?.inventory?.onHand || 0) - (product?.inventory?.reserved || 0));
  if (!product?.active || available < parsed.data.quantity) return NextResponse.json({ error: "Stock insuficiente" }, { status: 409 });
  const cart = await getCart(true);
  await prisma.cartItem.upsert({ where: { cartId_productId: { cartId: cart!.id, productId: product.id } }, update: { quantity: parsed.data.quantity }, create: { cartId: cart!.id, productId: product.id, quantity: parsed.data.quantity } });
  return GET();
}

export async function DELETE(request: Request) {
  const productId = new URL(request.url).searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId requerido" }, { status: 400 });
  const cart = await getCart();
  if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId } });
  return cart ? GET() : NextResponse.json({ items: [], subtotalCents: 0, count: 0 });
}
