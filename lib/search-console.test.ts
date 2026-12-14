import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, test } from "node:test";
import { demoReport, fillDays, pacificToday, periodRange, propertyMatches, shiftDate, sumMetrics } from "./search-console.ts";
import { connectionStatus, finishAuthorization, listProperties, startAuthorization, syncProperty } from "./server/google.ts";
import { readEncryptedToken, readReport } from "./server/store.ts";

const dir = mkdtempSync(path.join(tmpdir(), "seo-test-"));
process.env.SEO_DATA_DIR = dir;
process.env.GOOGLE_CLIENT_ID = "test-id";

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const NOW = new Date("2026-12-12T12:00:00Z");
type Body = { startDate: string; endDate: string; dimensions: string[] };
type Reply = { status?: number; json: unknown };
let onQuery: (body: Body) => Reply;
let onToken: (params: URLSearchParams) => Reply;

globalThis.fetch = (async (input: string, init: RequestInit) => {
  const url = String(input);
  const reply = url.endsWith("/token") ? onToken(init.body as URLSearchParams)
    : url.endsWith("/sites") ? { json: { siteEntry: [{ siteUrl: "sc-domain:uji.id", permissionLevel: "siteOwner" }, { siteUrl: "https://lain.id/", permissionLevel: "siteUnverifiedUser" }] } }
    : onQuery(JSON.parse(String(init.body)));
  return new Response(JSON.stringify(reply.json), { status: reply.status ?? 200 });
}) as typeof fetch;

beforeEach(async () => {
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  onToken = () => ({ json: { access_token: "access", refresh_token: "refresh-rahasia", scope: SCOPE } });
  onQuery = ({ startDate, endDate, dimensions }) => {
    if (dimensions[0] !== "date") return { json: { rows: [{ keys: [`${dimensions[0]}-a`], clicks: endDate === "2026-12-09" ? 5 : 2, impressions: 50, position: 4 }] } };
    const rows = [];
    for (let date = startDate < "2026-11-01" ? "2026-11-01" : startDate; date <= "2026-12-08"; date = shiftDate(date, 1)) rows.push({ keys: [date], clicks: 1, impressions: 10, position: 5 });
    return { json: { rows } };
  };
  await finishAuthorization("code", "verifier");
});

test("position is weighted by impressions and absent without any", () => {
  assert.deepEqual(sumMetrics([{ clicks: 1, impressions: 90, position: 2 }, { clicks: 0, impressions: 10, position: 12 }, { clicks: 0, impressions: 0, position: null }]), { clicks: 1, impressions: 100, position: 3 });
  assert.equal(sumMetrics([]).position, null);
});

test("periods are adjacent and equally long", () => {
  assert.deepEqual(periodRange("2026-12-09", 7), { start: "2026-12-03", end: "2026-12-09", previousStart: "2026-11-26", previousEnd: "2026-12-02" });
  assert.equal(pacificToday(new Date("2026-12-12T05:00:00Z")), "2026-12-11");
});

test("missing days become zero, not a gap", () => {
  const days = fillDays([{ date: "2026-12-02", clicks: 3, impressions: 9, position: 1 }], "2026-12-01", "2026-12-03");
  assert.deepEqual(days.map((d) => [d.date, d.clicks, d.position]), [["2026-12-01", 0, null], ["2026-12-02", 3, 1], ["2026-12-03", 0, null]]);
});

test("properties match their own domain only", () => {
  assert.equal(propertyMatches("sc-domain:infocontoh.id", "www.infocontoh.id"), true);
  assert.equal(propertyMatches("https://www.infocontoh.id/", "infocontoh.id"), true);
  assert.equal(propertyMatches("sc-domain:contoh.id", "infocontoh.id"), false);
});

test("authorization asks for read-only offline access with PKCE", () => {
  const params = new URL(startAuthorization("connect").url).searchParams;
  assert.equal(params.get("scope"), SCOPE);
  assert.equal(params.get("access_type"), "offline");
  assert.equal(params.get("code_challenge_method"), "S256");
});

test("the refresh token is never written in plain text", async () => {
  assert.ok(await readEncryptedToken());
  assert.equal(readFileSync(path.join(dir, "seo.db")).includes("refresh-rahasia"), false);
});

test("unverified properties are hidden", async () => {
  assert.deepEqual((await listProperties()).map((p) => p.siteUrl), ["sc-domain:uji.id"]);
});

test("sync stores totals, comparison, and top rows", async () => {
  await syncProperty("sc-domain:uji.id", NOW);
  const week = await readReport("sc-domain:uji.id", 7);
  assert.ok(week);
  assert.deepEqual([week.start, week.end], ["2026-12-03", "2026-12-09"]);
  assert.deepEqual([week.totals.clicks, week.totals.impressions, week.previous?.clicks], [6, 60, 7]);
  assert.equal(week.daily.at(-1)?.clicks, 0);
  assert.deepEqual([week.queries[0].key, week.queries[0].clicks, week.queries[0].previousClicks], ["query-a", 5, 2]);
  assert.equal((await readReport("sc-domain:uji.id", 28))?.previous, null, "data starts after the previous period does");
  assert.equal(await readReport("sc-domain:belum.id", 7), null);
});

test("a failed sync keeps the last good data", async () => {
  await syncProperty("sc-domain:gagal.id", NOW);
  const before = await readReport("sc-domain:gagal.id", 7);
  const working = onQuery;
  onQuery = (body) => body.dimensions[0] === "page" ? { status: 429, json: {} } : working(body);
  await assert.rejects(syncProperty("sc-domain:gagal.id", NOW), { code: "quota" });
  assert.deepEqual(await readReport("sc-domain:gagal.id", 7), before);
});

test("a disabled API is reported as such, not as missing access", async () => {
  onQuery = () => ({ status: 403, json: { error: { errors: [{ reason: "accessNotConfigured" }] } } });
  await assert.rejects(syncProperty("sc-domain:uji.id", NOW), { code: "api_disabled" });
});

test("revoked access disconnects but keeps synced data", async () => {
  await syncProperty("sc-domain:uji.id", NOW);
  onToken = () => ({ status: 400, json: { error: "invalid_grant" } });
  await assert.rejects(syncProperty("sc-domain:uji.id", NOW), { code: "reconnect" });
  assert.equal((await connectionStatus()).connected, false);
  assert.ok(await readReport("sc-domain:uji.id", 7));
});

test("a changed client secret asks to reconnect", async () => {
  process.env.GOOGLE_CLIENT_SECRET = "berbeda";
  await assert.rejects(listProperties(), { code: "reconnect" });
});

test("consent without the Search Console permission is refused", async () => {
  onToken = () => ({ json: { access_token: "a", refresh_token: "r", scope: "openid" } });
  await assert.rejects(finishAuthorization("code", "verifier"), { code: "scope" });
});

test("the demo report covers the requested period and has a comparison", () => {
  const report = demoReport(28, "2026-12-13");
  assert.equal(report.daily.length, 28);
  assert.equal(report.daily.at(-1)?.date, report.end);
  assert.ok(report.previous && report.totals.clicks > report.previous.clicks);
});
