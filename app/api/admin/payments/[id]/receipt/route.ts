import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../../../lib/auth";
import { prisma } from "../../../../../../lib/prisma";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const receipt = await prisma.paymentReceipt.findUnique({ where: { paymentId: id } });
  if (!receipt) return NextResponse.json({ error: "Comprobante no encontrado" }, { status: 404 });
  return new NextResponse(receipt.data, {
    headers: {
      "content-type": receipt.mimeType,
      "content-length": String(receipt.size),
      "content-disposition": `inline; filename="${receipt.originalName.replace(/["\\\r\n]/g, "_")}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
