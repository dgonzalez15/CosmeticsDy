import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../../../lib/auth";
import { repositories } from "../../../../../../lib/repositories";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) { const auth = await requireAdmin(); if (auth.response) return auth.response; const payment = await repositories.payments.get((await params).id); if (!payment?.receipt) return NextResponse.json({ error: "Comprobante no encontrado" }, { status: 404 }); const result = await repositories.receipts.createDownload(payment.receipt.objectKey); return NextResponse.redirect(new URL(result.downloadUrl, request.url)); }
