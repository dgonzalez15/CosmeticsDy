import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { repositories } from "../../../../../../lib/repositories";

const schema = z.object({ status: z.enum(["PROCESSING", "SHIPPED", "COMPLETED", "CANCELLED"]) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
  const { id } = await params;
  try {
    const current = await repositories.orders.getById(id);
    if (!current) throw new Error("ORDER_NOT_FOUND");
    const order = await repositories.orders.changeStatus({ orderId: id, expectedStatus: current.status, nextStatus: parsed.data.status, adminUserId: auth.session!.userId, idempotencyKey: `status:${id}:${current.status}:${parsed.data.status}` });
    await audit("ORDER_STATUS_CHANGED", "Order", id, auth.session!.userId, { status: parsed.data.status });
    return NextResponse.json(order);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (["INVALID_TRANSITION", "ORDER_NOT_FOUND"].includes(message)) return NextResponse.json({ error: "Ese cambio de estado no está permitido" }, { status: 409 });
    console.error("[orders][status]", error); return NextResponse.json({ error: "No se pudo actualizar el pedido" }, { status: 500 });
  }
}
