import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";

export const SESSION_COOKIE = "dy_admin_session";
export const CSRF_COOKIE = "dy_csrf";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function verifyPassword(password: string, stored: string) {
  const [algorithm, salt, expected] = stored.split(":");
  if (algorithm !== "scrypt" || !salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, "hex");
  return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
}

export async function createAdminSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const csrf = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await prisma.adminSession.create({
    data: { userId, tokenHash: digest(token), csrfHash: digest(csrf), expiresAt },
  });
  return { token, csrf, expiresAt };
}

export async function getAdminSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return prisma.adminSession.findFirst({
    where: { tokenHash: digest(token), revokedAt: null, expiresAt: { gt: new Date() }, user: { active: true } },
    include: { user: true },
  });
}

export async function requireAdmin(request?: Request, checkCsrf = false) {
  const session = await getAdminSession();
  if (!session) return { session: null, response: NextResponse.json({ error: "No autorizado" }, { status: 401 }) };

  if (checkCsrf) {
    const token = request?.headers.get("x-csrf-token") || "";
    if (!token || digest(token) !== session.csrfHash) {
      return { session: null, response: NextResponse.json({ error: "Token CSRF inválido" }, { status: 403 }) };
    }
  }
  return { session, response: null };
}

export async function revokeCurrentSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await prisma.adminSession.updateMany({ where: { tokenHash: digest(token) }, data: { revokedAt: new Date() } });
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
