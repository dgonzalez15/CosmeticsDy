import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { repositories } from "./repositories";

export { verifyPassword } from "./password";
export const SESSION_COOKIE = "dy_admin_session";
export const CSRF_COOKIE = "dy_csrf";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const equalDigest = (left: string, right: string) => { const a = Buffer.from(left); const b = Buffer.from(right); return a.length === b.length && timingSafeEqual(a, b); };

export async function createAdminSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const csrf = randomBytes(24).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  await repositories.sessions.putSession({ tokenHash: digest(token), userId, csrfHash: digest(csrf), expiresAtEpoch: Math.floor(expiresAt.getTime() / 1000), createdAt: now.toISOString() });
  return { token, csrf, expiresAt };
}

export async function getAdminSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await repositories.sessions.getSession(digest(token));
  if (!session || session.revokedAt || session.expiresAtEpoch <= Math.floor(Date.now() / 1000)) return null;
  const user = await repositories.sessions.getUserById(session.userId);
  return user?.active ? { ...session, user } : null;
}

export async function requireAdmin(request?: Request, checkCsrf = false) {
  const session = await getAdminSession();
  if (!session) return { session: null, response: NextResponse.json({ error: "No autorizado" }, { status: 401 }) };
  if (checkCsrf) {
    const token = request?.headers.get("x-csrf-token") || "";
    if (!token || !equalDigest(digest(token), session.csrfHash)) return { session: null, response: NextResponse.json({ error: "Token CSRF inválido" }, { status: 403 }) };
  }
  return { session, response: null };
}

export async function revokeCurrentSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await repositories.sessions.revokeSession(digest(token), new Date().toISOString());
}

export function setSessionCookies(response: NextResponse, session: { token: string; csrf: string; expiresAt: Date }) {
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(SESSION_COOKIE, session.token, { httpOnly: true, secure, sameSite: "strict", path: "/", expires: session.expiresAt });
  response.cookies.set(CSRF_COOKIE, session.csrf, { httpOnly: false, secure, sameSite: "strict", path: "/", expires: session.expiresAt });
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, expires: new Date(0), path: "/" });
  response.cookies.set(CSRF_COOKIE, "", { expires: new Date(0), path: "/" });
}

export function getClientCsrfToken() {
  if (typeof document === "undefined") return "";
  const item = document.cookie.split("; ").find((entry) => entry.startsWith(`${CSRF_COOKIE}=`));
  return item ? decodeURIComponent(item.split("=").slice(1).join("=")) : "";
}
