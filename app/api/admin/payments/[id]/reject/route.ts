import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "../../../../../../lib/audit";
import { requireAdmin } from "../../../../../../lib/auth";
import { repositories } from "../../../../../../lib/repositories";
const schema = z.object({ note: z.string().trim().min(3).max(300) });
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) { const auth = await requireAdmin(request, true); if (auth.response) return auth.response; const parsed = schema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: "Indica el motivo del rechazo" }, { status: 400 }); const { id } = await params; try { const payment = await repositories.payments.rejectReceipt(id, parsed.data.note, auth.session!.userId); await audit("PAYMENT_REJECTED", "Payment", id, auth.session!.userId, { note: parsed.data.note }); return NextResponse.json(payment); } catch { return NextResponse.json({ error: "El comprobante no se puede rechazar" }, { status: 409 }); } }
