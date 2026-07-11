import { NextResponse } from "next/server";
import { clearSessionCookies, revokeCurrentSession } from "../../../../lib/auth";

export async function POST() {
  await revokeCurrentSession();
  const response = NextResponse.json({ ok: true });
  clearSessionCookies(response);
  return response;
}
