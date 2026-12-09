import { NextResponse, type NextRequest } from "next/server";

const ALLOWED = new Set(["/", "/sign-up", "/sign-in", "/app"]);

/** Leaves the sample workspace. `next` is limited to a few local paths. */
export function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get("next") ?? "/";
  const url = request.nextUrl.clone();
  url.pathname = ALLOWED.has(next) ? next : "/";
  url.search = "";
  const res = NextResponse.redirect(url);
  res.cookies.set("sf_demo", "", { path: "/", maxAge: 0 });
  return res;
}
