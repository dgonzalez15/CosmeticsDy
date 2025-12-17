export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  // Local default matches start-all.sh (FastAPI on 5000)
  return process.env.PYTHON_BACKEND_URL || "http://127.0.0.1:5000";
}

async function proxy(request: Request, pathSegments: string[]) {
  const incomingUrl = new URL(request.url);
  const targetPath = `/${pathSegments.join("/")}`.replace(/\/+$/, "");

  const base = getPythonBaseUrl().replace(/\/+$/, "");
  const targetUrl = new URL(`${base}${targetPath}`);
  targetUrl.search = incomingUrl.search;

  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    if (hopByHopHeaders.has(key.toLowerCase())) continue;
    headers.set(key, value);
  }

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  let res: Response;
  try {
    res = await fetch(targetUrl, init);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "No se pudo conectar al backend de inventario";
    return new Response(
      `Bad Gateway: backend de inventario no disponible. (${message})\n` +
        `Configura PYTHON_BACKEND_URL o inicia FastAPI.`,
      { status: 502, headers: { "content-type": "text/plain; charset=utf-8" } }
    );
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

export async function GET(request: Request, context: { params: { path?: string[] } }) {
  return proxy(request, context.params.path ?? []);
}

export async function POST(request: Request, context: { params: { path?: string[] } }) {
  return proxy(request, context.params.path ?? []);
}

export async function PUT(request: Request, context: { params: { path?: string[] } }) {
  return proxy(request, context.params.path ?? []);
}

export async function PATCH(request: Request, context: { params: { path?: string[] } }) {
  return proxy(request, context.params.path ?? []);
}

export async function DELETE(request: Request, context: { params: { path?: string[] } }) {
  return proxy(request, context.params.path ?? []);
}

export async function OPTIONS(request: Request, context: { params: { path?: string[] } }) {
  return proxy(request, context.params.path ?? []);
}
