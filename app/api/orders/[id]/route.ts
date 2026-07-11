import { NextResponse } from "next/server";
import { findGuestOrder } from "../../../../lib/orders";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = request.headers.get("x-order-token") || new URL(request.url).searchParams.get("token") || "";
  const order = token ? await findGuestOrder(id, token) : null;
  return order ? NextResponse.json(order) : NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
}
