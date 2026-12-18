import {
  deleteGuest,
  importGuestsFromCsv,
  listGuests,
  syncGuestsFromPlatform,
  updateGuestSegment,
  upsertGuest,
} from "@/lib/server/crm-campaigns-db";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      return { neonConnected: false, guests: [] };
    }
    const guests = await listGuests(ctx.activeOrg.id);
    return { neonConnected: true, guests };
  });
}

export async function POST(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as {
      action?: "create" | "sync" | "import_csv";
      fullName?: string;
      email?: string;
      whatsapp?: string;
      segment?: string;
      preferences?: string;
      csvText?: string;
    } | null;

    if (body?.action === "sync") {
      const synced = await syncGuestsFromPlatform(ctx.activeOrg.id);
      const guests = await listGuests(ctx.activeOrg.id);
      return { synced, guests };
    }

    if (body?.action === "import_csv") {
      if (!body.csvText?.trim()) throw new GoogleError("invalid", "File CSV kosong.");
      const imported = await importGuestsFromCsv(ctx.activeOrg.id, body.csvText);
      const guests = await listGuests(ctx.activeOrg.id);
      return { imported, guests };
    }

    if (!body?.fullName?.trim() || (!body?.whatsapp?.trim() && !body?.email?.trim())) {
      throw new GoogleError("invalid", "Nama tamu dan minimal satu kontak (WhatsApp atau Email) wajib diisi.");
    }

    const guest = await upsertGuest({
      organizationId: ctx.activeOrg.id,
      fullName: body.fullName,
      email: body.email,
      whatsapp: body.whatsapp,
      segment: body.segment,
      preferences: body.preferences,
      source: "manual",
    });
    return { guest };
  });
}

export async function PATCH(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as { id?: string; segment?: string; preferences?: string } | null;
    if (!body?.id || !body?.segment) throw new GoogleError("invalid", "Parameter id dan segment wajib diisi.");
    await updateGuestSegment(ctx.activeOrg.id, body.id, body.segment, body.preferences);
    return { updated: true };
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
    await deleteGuest(ctx.activeOrg.id, id);
    return { deleted: true };
  });
}
