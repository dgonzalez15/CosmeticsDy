import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSession, setSessionCookies, verifyPassword } from "../../../../lib/auth";
import { prisma } from "../../../../lib/prisma";
import { createHash } from "node:crypto";

const schema = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });

export async function POST(request: Request) {
  const isForm = request.headers.get("content-type")?.includes("application/x-www-form-urlencoded") || false;
  const fail = (error: string, status: number) => isForm
    ? NextResponse.redirect(new URL(`/admin/login?error=${status === 429 ? "rate-limit" : "credentials"}`, request.url), 303)
    : NextResponse.json({ error }, { status });
  const identifier = `${request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}:${request.headers.get("user-agent") || "unknown"}`;
  const key = createHash("sha256").update(identifier).digest("hex");
  const current = await prisma.adminLoginAttempt.findUnique({ where: { identifierHash: key } });
  if (current?.blockedUntil && current.blockedUntil > new Date()) {
    return fail("Demasiados intentos. Intenta más tarde.", 429);
  }

  const body = isForm ? Object.fromEntries(await request.formData().catch(() => new FormData())) : await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail("Credenciales inválidas", 400);
  const user = await prisma.adminUser.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (!user?.active || !verifyPassword(parsed.data.password, user.passwordHash)) {
    const count = (current?.updatedAt && current.updatedAt > new Date(Date.now() - 15 * 60_000) ? current.attempts : 0) + 1;
    await prisma.adminLoginAttempt.upsert({ where: { identifierHash: key }, update: { attempts: count, blockedUntil: count >= 8 ? new Date(Date.now() + 15 * 60_000) : null }, create: { identifierHash: key, attempts: count, blockedUntil: count >= 8 ? new Date(Date.now() + 15 * 60_000) : null } });
    return fail("Credenciales inválidas", 401);
  }

  await prisma.adminLoginAttempt.deleteMany({ where: { identifierHash: key } });
  const session = await createAdminSession(user.id);
  const response = isForm ? NextResponse.redirect(new URL("/admin", request.url), 303) : NextResponse.json({ ok: true, email: user.email });
  setSessionCookies(response, session);
  return response;
}
