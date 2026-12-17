import type { AuditRun } from "./audit";
import type { BacklinkSnapshot, BingReport, DataClass, Ga4Property, Ga4Report } from "./integrations";
import type { AiPrompt, AiVisibilitySnapshot, SeoTask, WeeklyReview } from "./visibility";
import type { AiMeta, AppData, ContentBrief } from "./workspace";

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(url, init); } catch { throw new ApiError("network", "Dashboard server did not respond. Check your connection and try again."); }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(body?.code ?? "internal", body?.error ?? "Dashboard server returned an error.");
  return body as T;
}
export const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

export type SavedWorkspace = { data: AppData; version: number };
export const fetchWorkspace = () => api<SavedWorkspace | null>("/api/workspace");
export const storeWorkspace = (data: AppData, version: number) => api<{ version: number }>(`/api/workspace?version=${version}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });

export type AiStatus = { configured: boolean; provider: "gemini" | "openai" | null; model: string | null };
export const fetchAiStatus = () => api<AiStatus>("/api/ai/status");
export const requestAiBrief = (payload: { siteDomain: string; title: string; keyword: string; intent: ContentBrief["searchIntent"]; cluster: string; secondaryKeywords: string[]; existingUrls: string[] }) =>
  api<ContentBrief>("/api/ai/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
export const requestAiDraft = (payload: { siteDomain: string; title: string; keyword: string; brief: ContentBrief }) =>
  api<{ content: string; aiMeta: AiMeta }>("/api/ai/draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });

export const fetchAuditRuns = (siteId: string) => api<{ runs: AuditRun[] }>(`/api/audit?${new URLSearchParams({ siteId })}`);
export const runSiteAudit = (payload: { siteId: string; maxPages: number; startPath: string }) =>
  api<{ run: AuditRun; runs: AuditRun[] }>("/api/audit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });

export const fetchGa4Properties = () => api<Ga4Property[]>("/api/ga4/properties");
export const fetchGa4Report = (propertyId: string) => api<Ga4Report | null>(`/api/ga4?${new URLSearchParams({ propertyId })}`);
export const syncGa4Report = (propertyId: string, days = 28) =>
  api<Ga4Report>("/api/ga4", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ propertyId, days }) });

export const fetchBingStatusAndReport = (siteUrl?: string) =>
  api<{ configured: boolean; report: BingReport | null }>(`/api/bing${siteUrl ? `?${new URLSearchParams({ siteUrl })}` : ""}`);
export const fetchBingSites = () => api<string[]>("/api/bing/sites");
export const syncBingReport = (siteUrl: string) =>
  api<BingReport>("/api/bing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ siteUrl }) });

export const fetchBacklinkSnapshots = (siteId: string) =>
  api<{ snapshots: BacklinkSnapshot[] }>(`/api/backlinks?${new URLSearchParams({ siteId })}`);
export const importBacklinksSnapshot = (payload: { siteId: string; csv: string; provider: string; dataClass: DataClass }) =>
  api<{ snapshot: BacklinkSnapshot; skipped: number; snapshots: BacklinkSnapshot[] }>("/api/backlinks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });

export const fetchVisibility = (siteId: string) =>
  api<{ prompts: AiPrompt[]; snapshots: AiVisibilitySnapshot[] }>(`/api/visibility?${new URLSearchParams({ siteId })}`);
export const postVisibility = (payload: Record<string, unknown>) =>
  api<{ prompts: AiPrompt[]; snapshots: AiVisibilitySnapshot[] }>("/api/visibility", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });

export const fetchWeeklyCenter = (siteId: string) =>
  api<{ review: WeeklyReview; tasks: SeoTask[] }>(`/api/weekly?${new URLSearchParams({ siteId })}`);
export const postWeeklyTask = (payload: Record<string, unknown>) =>
  api<{ tasks: SeoTask[] }>("/api/weekly", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
