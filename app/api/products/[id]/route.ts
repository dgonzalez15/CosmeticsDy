import { NextResponse } from "next/server";
import { deleteProduct, getProduct, updateProduct, type Product } from "../../../../lib/productsStore";

export const runtime = "nodejs";

function isAuthorized(request: Request) {
  const expectedUser = process.env.ADMIN_USERNAME || "admin";
  const expectedPass = process.env.ADMIN_PASSWORD || "admin123";

  const header = request.headers.get("authorization");
  if (!header?.startsWith("Basic ")) return false;

  const base64 = header.slice("Basic ".length);
  const decoded = Buffer.from(base64, "base64").toString("utf8");
  const [user, pass] = decoded.split(":");
  return user === expectedUser && pass === expectedPass;
}

export async function GET(_: Request, context: { params: { id: string } }) {
  const product = await getProduct(context.params.id);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return NextResponse.json(product, { status: 200 });
}

export async function PUT(request: Request, context: { params: { id: string } }) {
  if (!isAuthorized(request)) {
    return new NextResponse("Autenticación requerida", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Admin Area"' },
    });
  }

  let body: Partial<Product>;
  try {
    body = (await request.json()) as Partial<Product>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON in request body" }, { status: 400 });
  }

  const updated = await updateProduct(context.params.id, {
    name: typeof body.name === "string" ? body.name : undefined,
    description: typeof body.description === "string" ? body.description : undefined,
    price: typeof body.price === "number" ? body.price : undefined,
    category: typeof body.category === "string" ? body.category : undefined,
    image: typeof body.image === "string" ? body.image : undefined,
  });

  if (!updated) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return NextResponse.json(updated satisfies Product, { status: 200 });
}

export async function DELETE(request: Request, context: { params: { id: string } }) {
  if (!isAuthorized(request)) {
    return new NextResponse("Autenticación requerida", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Admin Area"' },
    });
  }

  const deleted = await deleteProduct(context.params.id);
  if (!deleted) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}
