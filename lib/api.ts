import type { AppData } from "./workspace";

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(url, init); } catch { throw new ApiError("network", "Server dashboard tidak merespons. Periksa koneksi lalu coba lagi."); }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(body?.code ?? "internal", body?.error ?? "Server dashboard mengembalikan error.");
  return body as T;
}
export const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

export type SavedWorkspace = { data: AppData; version: number };
export const fetchWorkspace = () => api<SavedWorkspace | null>("/api/workspace");
export const storeWorkspace = (data: AppData, version: number) => api<{ version: number }>(`/api/workspace?version=${version}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
