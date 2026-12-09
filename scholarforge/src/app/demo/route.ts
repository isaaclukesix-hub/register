import { NextResponse, type NextRequest } from "next/server";

/**
 * Opens the sample workspace: fictional data, kept in this browser tab only.
 * Works with or without accounts configured, and never touches real records.
 */
export function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/app";
  url.search = "";
  const res = NextResponse.redirect(url);
  // Readable by the client so the workspace knows to load the sample store.
  res.cookies.set("sf_demo", "1", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 4, httpOnly: false, secure: request.nextUrl.protocol === "https:" });
  return res;
}
