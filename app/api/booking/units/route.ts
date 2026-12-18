import { createBookingUnit, deleteBookingUnit, listBookingUnits } from "@/lib/server/booking-db";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      return { neonConnected: false, orgSlug: "demo", units: [] };
    }
    const units = await listBookingUnits(ctx.activeOrg.id, false);
    return { neonConnected: true, orgSlug: ctx.activeOrg.slug, units };
  });
}

export async function POST(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as {
      unitType?: string;
      name?: string;
      description?: string;
      priceIdr?: number;
      capacity?: number;
      totalInventory?: number;
    } | null;

    const priceIdr = Number(body?.priceIdr);
    if (!body?.name?.trim() || Number.isNaN(priceIdr) || priceIdr <= 0) {
      throw new GoogleError("invalid", "Nama unit dan harga IDR (> 0) wajib diisi.");
    }

    const unit = await createBookingUnit({
      organizationId: ctx.activeOrg.id,
      unitType: body.unitType ?? "room",
      name: body.name,
      description: body.description,
      priceIdr,
      capacity: body.capacity,
      totalInventory: body.totalInventory,
    });
    return { unit };
  });
}

export async function DELETE(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) throw new GoogleError("invalid", "Parameter id wajib diisi.");
    await deleteBookingUnit(ctx.activeOrg.id, id);
    return { deleted: true };
  });
}
