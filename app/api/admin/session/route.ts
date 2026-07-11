import { NextResponse } from "next/server";
import { getAdminSession } from "../../../../lib/auth";

export async function GET() {
  const session = await getAdminSession();
  return session
    ? NextResponse.json({ authenticated: true, email: session.user.email })
    : NextResponse.json({ authenticated: false }, { status: 401 });
}
