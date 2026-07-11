import { NextResponse } from "next/server";
import { deleteProduct, getProduct, updateProduct, type Product } from "../../../../lib/productsStore";
import { requireAdmin } from "../../../../lib/auth";
import { isValidProductId, parseUpdateProductPayload } from "../../../../lib/productValidation";
import { audit } from "../../../../lib/audit";

export const runtime = "nodejs";

function ensureValidProductId(id: string) {
  if (!isValidProductId(id)) {
    return NextResponse.json({ error: "ID de producto inválido." }, { status: 400 });
  }
  return null;
}

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invalidId = ensureValidProductId(id);
  if (invalidId) return invalidId;

  try {
    const product = await getProduct(id);
    if (!product) return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
    return NextResponse.json(product, { status: 200 });
  } catch (error) {
    console.error("[products][GET:id]", error);
    return NextResponse.json({ error: "No se pudo obtener el producto." }, { status: 500 });
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invalidId = ensureValidProductId(id);
  if (invalidId) return invalidId;

  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido en el body." }, { status: 400 });
  }

  const parsed = parseUpdateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const updated = await updateProduct(id, parsed.data);
    if (!updated) return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
    await audit("PRODUCT_UPDATED", "Product", id, auth.session!.userId);
    return NextResponse.json(updated satisfies Product, { status: 200 });
  } catch (error) {
    if (error instanceof Error && error.message === "STOCK_BELOW_RESERVED") return NextResponse.json({ error: "La existencia no puede ser menor que las unidades reservadas." }, { status: 409 });
    console.error("[products][PUT:id]", error);
    return NextResponse.json({ error: "No se pudo actualizar el producto." }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invalidId = ensureValidProductId(id);
  if (invalidId) return invalidId;

  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;

  try {
    const deleted = await deleteProduct(id);
    if (!deleted) return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
    await audit("PRODUCT_DEACTIVATED", "Product", id, auth.session!.userId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("[products][DELETE:id]", error);
    return NextResponse.json({ error: "No se pudo eliminar el producto." }, { status: 500 });
  }
}
