import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSession, setSessionCookies, verifyPassword } from "../../../../lib/auth";
import { repositories } from "../../../../lib/repositories";

const schema = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });
const WINDOW_SECONDS = 15 * 60;
const MAX_ATTEMPTS = 8;

export async function POST(request: Request) {
  const isForm = request.headers.get("content-type")?.includes("application/x-www-form-urlencoded") || false;
  const fail = (error: string, status: number) => isForm ? NextResponse.redirect(new URL(`/admin/login?error=${status === 429 ? "rate-limit" : "credentials"}`, request.url), 303) : NextResponse.json({ error }, { status });
  const identifier = `${request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}:${request.headers.get("user-agent") || "unknown"}`;
  const key = createHash("sha256").update(identifier).digest("hex");
  const nowEpoch = Math.floor(Date.now() / 1000);
  const current = await repositories.loginAttempts.get(key);
  if (current?.blockedUntilEpoch && current.blockedUntilEpoch > nowEpoch) return fail("Demasiados intentos. Intenta más tarde.", 429);

  const body = isForm ? Object.fromEntries(await request.formData().catch(() => new FormData())) : await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail("Credenciales inválidas", 400);
  const user = await repositories.sessions.getUserByEmail(parsed.data.email.toLowerCase());
  if (!user?.active || !verifyPassword(parsed.data.password, user.passwordHash)) {
    const inWindow = current && current.windowStartedAtEpoch > nowEpoch - WINDOW_SECONDS;
    const attempts = (inWindow ? current.attempts : 0) + 1;
    const windowStartedAtEpoch = inWindow ? current.windowStartedAtEpoch : nowEpoch;
    await repositories.loginAttempts.put({ identifierHash: key, attempts, windowStartedAtEpoch, blockedUntilEpoch: attempts >= MAX_ATTEMPTS ? nowEpoch + WINDOW_SECONDS : undefined, expiresAtEpoch: nowEpoch + WINDOW_SECONDS * 2 });
    return fail("Credenciales inválidas", 401);
  }

  await repositories.loginAttempts.delete(key);
  const session = await createAdminSession(user.id);
  const response = isForm ? NextResponse.redirect(new URL("/admin", request.url), 303) : NextResponse.json({ ok: true, email: user.email });
  setSessionCookies(response, session);
  return response;
}
