import { NextResponse } from "next/server";
import { z } from "zod";
import { FOUNDER_COOKIE, checkFounderCode, founderToken } from "@/lib/server/founder";
import { clientIp, limit, tooMany } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const rl = limit(`founder:${clientIp(req)}`, 5, 15 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter, "Too many attempts. Try again later.");
  const body = z.object({ code: z.string().max(200) }).safeParse(await req.json().catch(() => null));
  const token = founderToken();
  if (!token) return NextResponse.json({ error: "Founder mode isn't configured on this server." }, { status: 404 });
  if (!body.success || !checkFounderCode(body.data.code)) return NextResponse.json({ error: "That code isn't right." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(FOUNDER_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(FOUNDER_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
