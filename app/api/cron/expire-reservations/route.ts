import { NextResponse } from "next/server";
import { expireReservations } from "../../../../lib/reservations";
export async function GET(request: Request) { const secret = process.env.CRON_SECRET; if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "No autorizado" }, { status: 401 }); return NextResponse.json({ expired: await expireReservations() }); }
