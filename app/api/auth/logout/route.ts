import { NextResponse } from "next/server";
import { redirectUri } from "@/lib/server/google";
import { assertOwnPage } from "@/lib/server/http";
import { SESSION_COOKIE } from "@/lib/server/session";

export function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/", redirectUri()), 303);
  // A refused request keeps the session: another website must not be able to sign the owner out.
  try { assertOwnPage(request); } catch { return response; }
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
