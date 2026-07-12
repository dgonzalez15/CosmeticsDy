import { NextResponse } from "next/server";
import { z } from "zod";
import { getCart, putCart } from "../../../lib/cart";
import { createGuestOrder } from "../../../lib/orders";

const schema = z.object({
  name: z.string().trim().min(2).max(120), email: z.email().max(254), phone: z.string().trim().min(7).max(30), notes: z.string().trim().max(500).optional(),
  address: z.object({ province: z.string().trim().min(2).max(80), city: z.string().trim().min(2).max(80), line1: z.string().trim().min(5).max(180), line2: z.string().trim().max(180).optional(), reference: z.string().trim().max(240).optional() }),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos de pedido inválidos", issues: parsed.error.issues.map((issue) => issue.path.join(".")) }, { status: 400 });
  const cart = await getCart();
  if (!cart) return NextResponse.json({ error: "El carrito está vacío" }, { status: 400 });
  try {
    const result = await createGuestOrder(cart, parsed.data);
    await putCart({ ...cart, items: [] });
    return NextResponse.json({ id: result.order.id, number: result.order.number, lookupToken: result.lookupToken, status: result.order.status }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "EMPTY_CART") return NextResponse.json({ error: "El carrito está vacío" }, { status: 400 });
    if (message.startsWith("STOCK:")) return NextResponse.json({ error: `Stock insuficiente para ${message.slice(6)}` }, { status: 409 });
    console.error("[orders][create]", error);
    return NextResponse.json({ error: "No se pudo crear el pedido" }, { status: 500 });
  }
}
