import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import { pacificToday, PERIODS, periodRange, shiftDate, type DailyRow, type Property } from "../search-console.ts";
import { deleteToken, readEncryptedToken, saveSync, writeEncryptedToken, type Breakdown, type Dimension } from "./store.ts";

const LOGIN_SCOPE = "openid email";
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
export const GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const API = "https://www.googleapis.com/webmasters/v3";
const HISTORY_DAYS = 480; // Search Console keeps 16 months.
const USUAL_LAG_DAYS = 3; // Final data is normally two to three days behind.

/** `message` is shown to the user, so it never contains tokens or raw responses. */
export class GoogleError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

function credentials() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}
function requireCredentials() {
  const found = credentials();
  if (!found) throw new GoogleError("not_configured", "Kredensial Google belum diisi di server.");
  return found;
}
const CALLBACK = "/api/integrations/google/callback";
/** On Vercel this is the project's production domain, so nothing has to be set there. */
export function redirectUri() {
  const { GOOGLE_REDIRECT_URI, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  return GOOGLE_REDIRECT_URI || (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}${CALLBACK}` : `http://localhost:3000${CALLBACK}`);
}

// The key comes from the client secret in the environment, so a copy of the database alone cannot be used to sign in.
function tokenKey() { return Buffer.from(hkdfSync("sha256", requireCredentials().secret, "", "hone-seo refresh token", 32)); }
function encrypt(text: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}
function decrypt(value: string) {
  const bytes = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", tokenKey(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

export async function connectionStatus() {
  const configured = credentials() !== null;
  return { configured, connected: configured && await readEncryptedToken() !== null };
}

/** "login" only asks who is signing in; "connect" asks for Search Console; "connect_ga4" adds GA4 read-only. */
export type Purpose = "login" | "connect" | "connect_ga4";
export function startAuthorization(purpose: Purpose) {
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: requireCredentials().id,
    redirect_uri: redirectUri(),
    response_type: "code",
    // Google only repeats the refresh token when consent is shown again.
    ...(purpose === "login"
      ? { scope: LOGIN_SCOPE, prompt: "select_account" }
      : { scope: purpose === "connect_ga4" ? `${SCOPE} ${GA4_SCOPE}` : SCOPE, access_type: "offline", prompt: "consent" }),
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return { url: url.toString(), state, verifier };
}

async function request(url: string, init: RequestInit) {
  try { return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(30_000) }); }
  catch { throw new GoogleError("network", "Google tidak bisa dihubungi. Periksa koneksi internet lalu coba lagi."); }
}
async function tokenRequest(params: Record<string, string>) {
  const { id, secret } = requireCredentials();
  const response = await request("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: id, client_secret: secret, ...params }) });
  const body = await response.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; scope?: string; id_token?: string; error?: string };
  return { ok: response.ok, body };
}

/** Throws unless the Google account that just signed in is the owner's. */
export async function finishLogin(code: string, verifier: string) {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!owner) throw new GoogleError("no_owner", "OWNER_EMAIL belum diisi di server.");
  const { ok, body } = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirectUri() });
  if (!ok || !body.id_token) throw new GoogleError("exchange", "Google menolak proses login. Periksa Client ID dan Client Secret.");
  // The token comes straight from Google over HTTPS, so per OpenID Connect its signature needs no separate check.
  const claims = JSON.parse(Buffer.from(body.id_token.split(".")[1] ?? "", "base64url").toString("utf8")) as { aud?: string; email?: string; email_verified?: boolean };
  if (claims.aud !== requireCredentials().id || claims.email_verified !== true || claims.email?.toLowerCase() !== owner) throw new GoogleError("not_owner", "Akun Google ini bukan pemilik dashboard.");
}

export async function finishAuthorization(code: string, verifier: string, purpose: Purpose = "connect") {
  const { ok, body } = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirectUri() });
  if (!ok || !body.refresh_token) throw new GoogleError("exchange", "Google menolak proses login. Periksa Client ID dan Client Secret.");
  const granted = body.scope?.split(" ") ?? [];
  if (!granted.includes(SCOPE)) throw new GoogleError("scope", "Izin baca Search Console belum dicentang.");
  if (purpose === "connect_ga4" && !granted.includes(GA4_SCOPE)) throw new GoogleError("scope", "Izin baca Google Analytics 4 belum dicentang.");
  await writeEncryptedToken(encrypt(body.refresh_token));
}

async function storedToken() {
  const stored = await readEncryptedToken();
  if (!stored) throw new GoogleError("not_connected", "Akun Google belum terhubung.");
  try { return decrypt(stored); }
  catch { // The client secret changed since the token was saved.
    await deleteToken();
    throw new GoogleError("reconnect", "Kredensial Google berubah. Hubungkan ulang akun Google.");
  }
}
async function accessToken() {
  const { ok, body } = await tokenRequest({ grant_type: "refresh_token", refresh_token: await storedToken() });
  if (ok && body.access_token) return body.access_token;
  if (body.error === "invalid_grant") {
    await deleteToken();
    throw new GoogleError("reconnect", "Izin Google sudah berakhir atau dicabut. Hubungkan ulang akun Google.");
  }
  throw new GoogleError("refresh", "Google menolak permintaan. Periksa Client ID dan Client Secret.");
}
export { accessToken as getGoogleAccessToken };

export async function disconnect() {
  let token: string | null = null;
  try { token = await storedToken(); } catch { /* Nothing usable left to revoke. */ }
  await deleteToken();
  if (token) await request("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token }) }).catch(() => undefined);
}

async function callApi<T>(token: string, path: string, body?: unknown): Promise<T> {
  const response = await request(`${API}${path}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (response.ok) return await response.json() as T;
  const reason = (await response.json().catch(() => null) as { error?: { errors?: { reason?: string }[] } } | null)?.error?.errors?.[0]?.reason;
  if (reason === "accessNotConfigured") throw new GoogleError("api_disabled", "Google Search Console API belum diaktifkan di project Google Cloud.");
  if (response.status === 429 || reason === "quotaExceeded" || reason === "rateLimitExceeded") throw new GoogleError("quota", "Kuota Google sedang habis. Coba lagi nanti.");
  if (response.status === 403 || response.status === 404) throw new GoogleError("forbidden", "Akun Google ini tidak punya akses ke properti tersebut.");
  throw new GoogleError("api", `Search Console mengembalikan error ${response.status}. Coba lagi nanti.`);
}

export async function listProperties(): Promise<Property[]> {
  const { siteEntry = [] } = await callApi<{ siteEntry?: Property[] }>(await accessToken(), "/sites");
  return siteEntry.filter((s) => s.permissionLevel !== "siteUnverifiedUser").map(({ siteUrl, permissionLevel }) => ({ siteUrl, permissionLevel }));
}

type ApiRow = { keys: string[]; clicks: number; impressions: number; position: number };

/** Fetches everything first and stores it last, so a failure leaves the previous data untouched. */
export async function syncProperty(property: string, now = new Date()) {
  const token = await accessToken();
  const query = async (startDate: string, endDate: string, dimension: "date" | Dimension, rowLimit: number) => {
    const { rows = [] } = await callApi<{ rows?: ApiRow[] }>(token, `/sites/${encodeURIComponent(property)}/searchAnalytics/query`, { startDate, endDate, dimensions: [dimension], type: "web", dataState: "final", rowLimit });
    return rows.map((r) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: r.position }));
  };
  const today = pacificToday(now);
  const daily: DailyRow[] = (await query(shiftDate(today, -HISTORY_DAYS), today, "date", 25_000)).map(({ key, ...rest }) => ({ date: key, ...rest }));
  // A quiet site can have empty recent days, so the last returned date alone would end the period too early.
  const end = daily.reduce((latest, r) => r.date > latest ? r.date : latest, shiftDate(today, -USUAL_LAG_DAYS));

  const breakdowns = await Promise.all(PERIODS.flatMap((days) => (["query", "page"] as const).flatMap((dimension) => (["current", "previous"] as const).map(async (span): Promise<Breakdown> => {
    const range = periodRange(end, days);
    const rows = span === "current" ? await query(range.start, range.end, dimension, 1000) : await query(range.previousStart, range.previousEnd, dimension, 1000);
    return { dimension, days, span, rows };
  }))));
  await saveSync(property, end, daily, breakdowns);
}
