import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/auth";
import { prisma } from "../../../../lib/prisma";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const orders = await prisma.order.findMany({ include: { items: true, address: true, shippingQuote: true, payments: { include: { receipt: { select: { id: true, originalName: true, mimeType: true, size: true, uploadedAt: true, reviewedAt: true, reviewNote: true } } } } }, orderBy: { createdAt: "desc" }, take: 100 });
  return NextResponse.json(orders);
}
