import { NextResponse, type NextRequest } from "next/server";
import { finishAuthorization, finishLogin, GoogleError } from "@/lib/server/google";
import { assertSignedIn, OAUTH_COOKIE, returnToApp } from "@/lib/server/http";
import { createSession, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/server/session";

async function complete(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const [state, verifier, purpose] = request.cookies.get(OAUTH_COOKIE.name)?.value.split(".") ?? [];
  if (!state || !verifier || params.get("state") !== state) return "state";
  const code = params.get("code");
  if (!code) return "denied";
  try {
    if (purpose === "login") {
      await finishLogin(code, verifier);
      return "signed_in";
    }
    assertSignedIn(request);
    await finishAuthorization(code, verifier, purpose === "connect_ga4" ? "connect_ga4" : "connect");
    return "connected";
  } catch (error) {
    if (error instanceof GoogleError) return error.code;
    console.error(error);
    return "internal";
  }
}

export async function GET(request: NextRequest) {
  const result = await complete(request);
  const response = NextResponse.redirect(result === "signed_in" ? new URL("/", returnToApp("")) : returnToApp(result), 303);
  if (result === "signed_in") response.cookies.set(SESSION_COOKIE, createSession(), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
  response.cookies.set(OAUTH_COOKIE.name, "", { path: OAUTH_COOKIE.path, maxAge: 0 });
  return response;
}
