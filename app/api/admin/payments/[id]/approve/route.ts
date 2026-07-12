import { NextResponse } from "next/server";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { repositories } from "../../../../../../lib/repositories";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) { const auth = await requireAdmin(request, true); if (auth.response) return auth.response; const { id } = await params; try { const payment = await repositories.payments.approveTransfer(id, auth.session!.userId, `manual:${id}`); await audit("PAYMENT_APPROVED", "Payment", id, auth.session!.userId); return NextResponse.json(payment); } catch (error) { console.error("[payments][approve]", error); return NextResponse.json({ error: "No se pudo aprobar el pago" }, { status: 409 }); } }
