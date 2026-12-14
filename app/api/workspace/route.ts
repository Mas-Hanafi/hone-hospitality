import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { readWorkspace, writeWorkspace } from "@/lib/server/store";
import { parseWorkspace } from "@/lib/workspace";

const MAX_LENGTH = 4_000_000; // Vercel refuses request bodies over 4.5 MB.

export function GET(request: Request) {
  return respond(request, async () => {
    const saved = await readWorkspace();
    return saved && { data: JSON.parse(saved.data), version: saved.version };
  });
}

/** The body is the workspace itself; `?version=` is the version it was based on. */
export function PUT(request: Request) {
  return respond(request, async () => {
    const version = Number(new URL(request.url).searchParams.get("version") ?? NaN);
    if (!Number.isSafeInteger(version) || version < 0) throw new GoogleError("invalid", "Versi data tidak valid.");
    const text = await request.text();
    if (text.length > MAX_LENGTH) throw new GoogleError("invalid", "Data terlalu besar untuk disimpan.");
    const data = parseWorkspace(text);
    if (!data) throw new GoogleError("invalid", "Data tidak valid dan tidak disimpan.");
    const saved = await writeWorkspace(JSON.stringify(data), version);
    if (saved === null) throw new GoogleError("conflict", "Data sudah diubah di perangkat atau tab lain.");
    return { version: saved };
  });
}
