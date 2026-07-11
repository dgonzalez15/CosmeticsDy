import { NextResponse } from "next/server";
import { findGuestOrder } from "../../../../../../../lib/orders";
import { prisma } from "../../../../../../../lib/prisma";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const hasSignature = (type: string, bytes: Uint8Array) => {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10";
  if (type === "image/webp") return new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
  if (type === "application/pdf") return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  return false;
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string; paymentId: string }> }) {
  const { id, paymentId } = await params;
  const token = request.headers.get("x-order-token") || "";
  const order = token ? await findGuestOrder(id, token) : null;
  const payment = order?.payments.find((candidate) => candidate.id === paymentId && candidate.method === "BANK_TRANSFER");
  if (!order || order.status !== "AWAITING_PAYMENT" || !payment || !["PENDING", "FAILED"].includes(payment.status)) {
    return NextResponse.json({ error: "No se puede adjuntar un comprobante a este pago" }, { status: 409 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("receipt");
  if (!(file instanceof File)) return NextResponse.json({ error: "Selecciona un comprobante" }, { status: 400 });
  if (!ALLOWED_TYPES.has(file.type)) return NextResponse.json({ error: "Usa una imagen JPG, PNG, WebP o un archivo PDF" }, { status: 415 });
  if (file.size < 1 || file.size > MAX_BYTES) return NextResponse.json({ error: "El archivo debe pesar máximo 5 MB" }, { status: 413 });

  const data = Buffer.from(await file.arrayBuffer());
  if (!hasSignature(file.type, data)) return NextResponse.json({ error: "El contenido del archivo no coincide con su formato" }, { status: 415 });
  const receipt = await prisma.paymentReceipt.upsert({
    where: { paymentId },
    update: { originalName: file.name.slice(0, 180), mimeType: file.type, size: file.size, data, uploadedAt: new Date(), reviewedAt: null, reviewNote: null },
    create: { paymentId, originalName: file.name.slice(0, 180), mimeType: file.type, size: file.size, data },
    select: { id: true, originalName: true, size: true, uploadedAt: true },
  });
  await prisma.payment.update({ where: { id: paymentId }, data: { status: "PENDING" } });
  return NextResponse.json(receipt, { status: 201 });
}
