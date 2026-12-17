import { NextResponse } from "next/server";
import { GoogleError, redirectUri, startAuthorization, type Purpose } from "./google.ts";
import { isSignedIn, SESSION_COOKIE } from "./session.ts";

export const OAUTH_COOKIE = { name: "google_oauth", path: "/api/integrations/google" };

/**
 * These routes only answer pages served by the app itself, also on localhost where there is no login. Checking Host
 * blocks DNS rebinding and preview deployments, and Sec-Fetch-Site blocks other websites open in the same browser.
 */
export function assertOwnPage(request: Request) {
  const app = new URL(redirectUri());
  if (request.headers.get("host") !== app.host) throw new GoogleError("origin", `Buka dashboard lewat ${app.origin} agar koneksi Google berfungsi.`);
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") throw new GoogleError("origin", "Permintaan dari situs lain ditolak.");
}

export function assertSignedIn(request: Request) {
  const cookie = request.headers.get("cookie")?.split("; ").find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  if (!isSignedIn(cookie)) throw new GoogleError("login", "Sesi Anda berakhir. Muat ulang halaman untuk masuk lagi.");
}

const STATUS: Record<string, number> = { login: 401, conflict: 409, origin: 403, invalid: 400, not_configured: 409, not_connected: 409, reconnect: 409, forbidden: 403, quota: 429 };

export async function respond(request: Request, work: () => unknown) {
  const headers = { "cache-control": "no-store" };
  try {
    assertOwnPage(request);
    assertSignedIn(request);
    return Response.json(await work(), { headers });
  } catch (error) {
    if (error instanceof GoogleError) return Response.json({ code: error.code, error: error.message }, { status: STATUS[error.code] ?? 502, headers });
    console.error(error);
    return Response.json({ code: "internal", error: "Terjadi kesalahan di server. Detailnya ada di log server." }, { status: 500, headers });
  }
}

/** Sends the browser back to the dashboard, which turns the code into a message. */
export function returnToApp(code: string) { return new URL(`/?google=${encodeURIComponent(code)}`, redirectUri()); }

/** Sends the browser to Google. What it is for is remembered in the cookie, because both kinds share one callback address. */
export function beginGoogle(request: Request, purpose: Purpose) {
  try {
    assertOwnPage(request);
    if (purpose === "connect" || purpose === "connect_ga4") assertSignedIn(request);
    const { url, state, verifier } = startAuthorization(purpose);
    const response = NextResponse.redirect(url, 303);
    // Lax, because the callback arrives as a top-level navigation from accounts.google.com.
    response.cookies.set(OAUTH_COOKIE.name, `${state}.${verifier}.${purpose}`, { httpOnly: true, sameSite: "lax", secure: redirectUri().startsWith("https:"), path: OAUTH_COOKIE.path, maxAge: 600 });
    return response;
  } catch (error) {
    if (error instanceof GoogleError) return NextResponse.redirect(returnToApp(error.code), 303);
    throw error;
  }
}
