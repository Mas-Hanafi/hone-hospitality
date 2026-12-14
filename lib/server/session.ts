import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { redirectUri } from "./google.ts";

// The __Host- prefix makes browsers refuse this cookie unless it is Secure and belongs to exactly this domain.
export const SESSION_COOKIE = "__Host-session";
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

/**
 * Only the development server on localhost works without signing in. A production build asks for it wherever it runs,
 * because behind a proxy the Host header says nothing about who is connecting.
 */
export function loginRequired() { return Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production" || new URL(redirectUri()).hostname !== "localhost"; }

/**
 * Nothing is stored on the server: the cookie is its expiry time plus a signature. Changing OWNER_EMAIL or the Google
 * client secret makes every existing session invalid.
 */
function sign(expires: string) {
  const { GOOGLE_CLIENT_SECRET: secret, OWNER_EMAIL: owner } = process.env;
  if (!secret || !owner) return null;
  const key = Buffer.from(hkdfSync("sha256", secret, "", "hone-seo session", 32));
  return createHmac("sha256", key).update(`${expires}.${owner.trim().toLowerCase()}`).digest();
}

export function createSession(now = Date.now()) {
  const expires = String(now + SESSION_SECONDS * 1000);
  const signature = sign(expires);
  if (!signature) throw new Error("OWNER_EMAIL or GOOGLE_CLIENT_SECRET is not set.");
  return `${expires}.${signature.toString("base64url")}`;
}

export function isSignedIn(cookie: string | undefined, now = Date.now()) {
  if (!loginRequired()) return true;
  const [, expires, given] = cookie?.match(/^(\d{1,15})\.([\w-]{43})$/) ?? [];
  if (!expires || Number(expires) <= now) return false;
  const expected = sign(expires);
  return expected !== null && timingSafeEqual(expected, Buffer.from(given, "base64url"));
}
