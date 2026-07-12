import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/auth";
import { repositories } from "../../../../lib/repositories";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const orders = await repositories.orders.listByStatus(undefined, 100);
  return NextResponse.json(orders.map((order) => ({ ...order, shippingCents: order.shippingCents ?? null, totalCents: order.totalCents ?? null, payments: [] })));
}
