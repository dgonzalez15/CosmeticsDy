import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { prisma } from "../../../../../../lib/prisma";

const schema = z.object({ note: z.string().trim().min(3).max(300) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Indica el motivo del rechazo" }, { status: 400 });
  const { id } = await params;
  const payment = await prisma.payment.findUnique({ where: { id }, include: { receipt: true } });
  if (!payment?.receipt || payment.method !== "BANK_TRANSFER" || payment.status !== "PENDING") return NextResponse.json({ error: "El comprobante no se puede rechazar" }, { status: 409 });
  await prisma.$transaction([
    prisma.payment.update({ where: { id }, data: { status: "FAILED" } }),
    prisma.paymentReceipt.update({ where: { paymentId: id }, data: { reviewedAt: new Date(), reviewNote: parsed.data.note } }),
  ]);
  await audit("PAYMENT_REJECTED", "Payment", id, auth.session!.userId, { note: parsed.data.note });
  return NextResponse.json({ ok: true });
}
