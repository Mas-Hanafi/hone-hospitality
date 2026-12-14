import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { finishLogin, redirectUri, startAuthorization } from "./server/google.ts";
import { createSession, isSignedIn, loginRequired, SESSION_SECONDS } from "./server/session.ts";
import { readWorkspace, writeWorkspace } from "./server/store.ts";

process.env.SEO_DATA_DIR = mkdtempSync(path.join(tmpdir(), "seo-online-"));
delete process.env.GOOGLE_REDIRECT_URI;

let claims: Record<string, unknown>;
globalThis.fetch = (async () => Response.json({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` })) as typeof fetch;

beforeEach(() => {
  Object.assign(process.env, { VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "seo.example.app", GOOGLE_CLIENT_ID: "test-id", GOOGLE_CLIENT_SECRET: "test-secret", OWNER_EMAIL: "Owner@example.com" });
  claims = { aud: "test-id", email: "owner@example.com", email_verified: true };
});
afterEach(() => { for (const name of ["VERCEL", "VERCEL_PROJECT_PRODUCTION_URL"]) delete process.env[name]; });

test("login is needed everywhere except on localhost", () => {
  assert.equal(redirectUri(), "https://seo.example.app/api/integrations/google/callback");
  assert.equal(loginRequired(), true);
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  assert.equal(loginRequired(), true, "still on Vercel");
  assert.equal(isSignedIn(undefined), false);
  delete process.env.VERCEL;
  assert.equal(loginRequired(), false);
  assert.equal(isSignedIn(undefined), true);
});

test("a session is valid until it expires and cannot be altered", () => {
  const now = Date.now();
  const session = createSession(now);
  const [expires, signature] = session.split(".");
  assert.equal(isSignedIn(session, now), true);
  assert.equal(isSignedIn(session, now + SESSION_SECONDS * 1000), false);
  assert.equal(isSignedIn(`${Number(expires) + 1}.${signature}`, now), false);
  assert.equal(isSignedIn(`${expires}.${"A".repeat(43)}`, now), false);
  for (const junk of ["", ".", expires, `${expires}.`, `${session}x`]) assert.equal(isSignedIn(junk, now), false);
});

test("a new owner or client secret ends old sessions, and missing settings let nobody in", () => {
  const session = createSession();
  process.env.OWNER_EMAIL = "lain@example.com";
  assert.equal(isSignedIn(session), false);
  process.env.OWNER_EMAIL = "";
  assert.equal(isSignedIn(session), false);
  process.env.OWNER_EMAIL = "owner@example.com";
  assert.equal(isSignedIn(session), true);
  process.env.GOOGLE_CLIENT_SECRET = "berbeda";
  assert.equal(isSignedIn(session), false);
});

test("only the owner's verified Google account can sign in", async () => {
  await finishLogin("code", "verifier");
  claims = { ...claims, email: "lain@example.com" };
  await assert.rejects(finishLogin("code", "verifier"), { code: "not_owner" });
  claims = { ...claims, email: "owner@example.com", email_verified: false };
  await assert.rejects(finishLogin("code", "verifier"), { code: "not_owner" });
  claims = { ...claims, email_verified: true, aud: "aplikasi-lain" };
  await assert.rejects(finishLogin("code", "verifier"), { code: "not_owner" });
  process.env.OWNER_EMAIL = " ";
  await assert.rejects(finishLogin("code", "verifier"), { code: "no_owner" });
});

test("signing in does not ask for Search Console access", () => {
  const params = new URL(startAuthorization("login").url).searchParams;
  assert.equal(params.get("scope"), "openid email");
  assert.equal(params.get("access_type"), null);
});

test("a stale device cannot overwrite newer work", async () => {
  delete process.env.VERCEL;
  assert.equal(await readWorkspace(), null);
  assert.equal(await writeWorkspace("a", 0), 1);
  assert.equal(await writeWorkspace("terlambat", 0), null);
  assert.equal(await writeWorkspace("b", 1), 2);
  assert.equal(await writeWorkspace("terlambat", 1), null);
  assert.deepEqual(await readWorkspace(), { data: "b", version: 2 });
});

test("a production build on a self-hosted server asks for login, whatever its address", () => {
  delete process.env.VERCEL;
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  Object.assign(process.env, { NODE_ENV: "production" });
  try { assert.equal(loginRequired(), true); }
  finally { delete (process.env as Record<string, string | undefined>).NODE_ENV; }
});
