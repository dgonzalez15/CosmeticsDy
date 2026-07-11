import { NextResponse } from "next/server";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { markPaymentSucceeded } from "../../../../../../lib/payments";
import { prisma } from "../../../../../../lib/prisma";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request, true); if (auth.response) return auth.response;
  const { id } = await params;
  const candidate = await prisma.payment.findUnique({ where: { id } });
  if (!candidate || candidate.method !== "BANK_TRANSFER" || candidate.status !== "PENDING") return NextResponse.json({ error: "La transferencia no está pendiente" }, { status: 409 });
  const receipt = await prisma.paymentReceipt.findUnique({ where: { paymentId: id }, select: { id: true } });
  if (!receipt) return NextResponse.json({ error: "El cliente todavía no adjuntó un comprobante" }, { status: 409 });
  try { const payment = await markPaymentSucceeded(id, `manual:${id}`, "BANK_TRANSFER_APPROVED", { approvedBy: auth.session!.userId }); await prisma.paymentReceipt.update({ where: { paymentId: id }, data: { reviewedAt: new Date(), reviewNote: "Aprobado" } }); await audit("PAYMENT_APPROVED", "Payment", id, auth.session!.userId); return NextResponse.json(payment); }
  catch (error) { console.error("[payments][approve]", error); return NextResponse.json({ error: "No se pudo aprobar el pago" }, { status: 409 }); }
}
