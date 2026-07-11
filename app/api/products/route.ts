import { NextResponse } from "next/server";
import { createProduct, readProducts, type Product } from "../../../lib/productsStore";
import { requireAdmin } from "../../../lib/auth";
import { parseCreateProductPayload } from "../../../lib/productValidation";
import { audit } from "../../../lib/audit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    if (includeInactive) {
      const auth = await requireAdmin();
      if (auth.response) return auth.response;
    }
    const products = await readProducts(includeInactive);
    return NextResponse.json(products, { status: 200 });
  } catch (error) {
    console.error("[products][GET]", error);
    return NextResponse.json({ error: "No se pudieron cargar los productos." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request, true);
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido en el body." }, { status: 400 });
  }

  const parsed = parseCreateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const newProduct: Product = await createProduct(parsed.data);
    await audit("PRODUCT_CREATED", "Product", newProduct.id, auth.session!.userId);
    return NextResponse.json(newProduct, { status: 201 });
  } catch (error) {
    console.error("[products][POST]", error);
    return NextResponse.json({ error: "No se pudo crear el producto." }, { status: 500 });
  }
}
