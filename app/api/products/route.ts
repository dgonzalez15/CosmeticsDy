import { NextResponse } from "next/server";
import { createProduct, readProducts, type Product } from "../../../lib/productsStore";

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

export async function GET() {
  const products = await readProducts();
  return NextResponse.json(products, { status: 200 });
}

export async function POST(request: Request) {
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

  if (!body?.name || typeof body.name !== "string") {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const newProduct: Product = await createProduct({
    name: body.name,
    description: body.description || "",
    price: typeof body.price === "number" ? body.price : 0,
    category: body.category || "",
    image: body.image || "",
  });

  return NextResponse.json(newProduct, { status: 201 });
}
