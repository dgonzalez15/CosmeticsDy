export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { requireAdmin } from "../../../lib/auth";

const hopByHopHeaders = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
]);

function getPythonBaseUrl() {
  // Local default matches start-all.sh (FastAPI on 5050).
  // Nota: en macOS el puerto 5000 puede estar ocupado por servicios del sistema y devolver 403.
  return process.env.INVENTORY_SERVICE_URL || process.env.PYTHON_BACKEND_URL || "http://127.0.0.1:5050";
}

async function proxy(request: Request, pathSegments: string[]) {
  const mutation = request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS";
  const auth = await requireAdmin(request, false);
  if (auth.response) return auth.response;
  if (mutation) {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) return Response.json({ error: "Origen inválido" }, { status: 403 });
  }
  const incomingUrl = new URL(request.url);
  const safePath = pathSegments.map((segment) => encodeURIComponent(segment)).join("/");
  const targetPath = `/${safePath}`.replace(/\/+$/, "");

  const base = getPythonBaseUrl().replace(/\/+$/, "");
  const targetUrl = new URL(`${base}${targetPath}`);
  targetUrl.search = incomingUrl.search;

  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    if (hopByHopHeaders.has(key.toLowerCase())) continue;
    if (key.toLowerCase() !== "authorization" && key.toLowerCase() !== "cookie") headers.set(key, value);
  }
  const serviceToken = process.env.INVENTORY_SERVICE_TOKEN;
  if (!serviceToken) return Response.json({ error: "INVENTORY_SERVICE_TOKEN no configurado" }, { status: 503 });
  headers.set("authorization", `Bearer ${serviceToken}`);

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  let res: Response;
  try {
    res = await fetch(targetUrl, { ...init, signal: controller.signal });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "No se pudo conectar al backend de inventario";
    return new Response(
      `Bad Gateway: backend de inventario no disponible. (${message})\n` +
        `Configura PYTHON_BACKEND_URL o inicia FastAPI.`,
      { status: 502, headers: { "content-type": "text/plain; charset=utf-8" } }
    );
  } finally {
    clearTimeout(timeout);
  }

  const outHeaders = new Headers();
  for (const [key, value] of res.headers.entries()) {
    if (hopByHopHeaders.has(key.toLowerCase())) continue;
    outHeaders.set(key, value);
  }

  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: outHeaders,
  });
}

export async function GET(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  return proxy(request, (await context.params).path ?? []);
}

export async function POST(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  return proxy(request, (await context.params).path ?? []);
}

export async function PUT(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  return proxy(request, (await context.params).path ?? []);
}

export async function PATCH(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  return proxy(request, (await context.params).path ?? []);
}

export async function DELETE(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  return proxy(request, (await context.params).path ?? []);
}

export async function OPTIONS(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  return proxy(request, (await context.params).path ?? []);
}
