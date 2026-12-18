import { NextResponse } from "next/server";
import { checkPropertyLimit } from "@/lib/entitlements";
import { GoogleError } from "@/lib/server/google";
import { assertOwnPage, assertSignedIn, respond } from "@/lib/server/http";
import {
  createOrganizationForUser,
  createPropertyForOrg,
  isNeonConfigured,
  listPropertiesForOrg,
} from "@/lib/server/neon";
import { ORG_COOKIE, resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, () => resolveTenantContext(request));
}

type TenantAction =
  | { action: "switch_org"; organizationId: string }
  | { action: "create_org"; name: string }
  | {
      action: "create_property";
      name: string;
      domain?: string;
      propertyType?: string;
      city?: string;
      directBookingUrl?: string;
    };

export async function POST(request: Request) {
  try {
    assertOwnPage(request);
    assertSignedIn(request);

    if (!isNeonConfigured()) {
      return NextResponse.json({ error: "DATABASE_URL (Neon) belum diatur." }, { status: 409 });
    }

    const body = (await request.json().catch(() => null)) as TenantAction | null;
    if (!body?.action) {
      return NextResponse.json({ error: "Aksi tenant tidak valid." }, { status: 400 });
    }

    const ctx = await resolveTenantContext(request);
    if (!ctx.user) {
      return NextResponse.json({ error: "User tidak ditemukan." }, { status: 401 });
    }

    if (body.action === "switch_org") {
      const target = ctx.organizations.find((o) => o.id === body.organizationId);
      if (!target) {
        return NextResponse.json({ error: "Organisasi tidak ditemukan atau tidak memiliki akses." }, { status: 403 });
      }
      const properties = await listPropertiesForOrg(target.id);
      const res = NextResponse.json({ ...ctx, activeOrg: target, properties }, { headers: { "cache-control": "no-store" } });
      res.cookies.set(ORG_COOKIE, target.id, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
      return res;
    }

    if (body.action === "create_org") {
      const name = (body.name ?? "").trim();
      if (!name) return NextResponse.json({ error: "Nama organisasi wajib diisi." }, { status: 400 });
      const created = await createOrganizationForUser(ctx.user.id, name);
      const res = NextResponse.json(
        {
          ...ctx,
          organizations: [...ctx.organizations, created],
          activeOrg: created,
          properties: [],
        },
        { headers: { "cache-control": "no-store" } }
      );
      res.cookies.set(ORG_COOKIE, created.id, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
      return res;
    }

    if (body.action === "create_property") {
      if (!ctx.activeOrg) {
        return NextResponse.json({ error: "Pilih organisasi aktif dulu." }, { status: 400 });
      }
      const name = (body.name ?? "").trim();
      if (!name) return NextResponse.json({ error: "Nama properti wajib diisi." }, { status: 400 });

      const guard = checkPropertyLimit(ctx.activeOrg.seoTier, ctx.properties.length);
      if (!guard.allowed) {
        return NextResponse.json({ error: guard.reasonId || guard.reasonEn, code: "plan_limit" }, { status: 403 });
      }

      const created = await createPropertyForOrg({
        organizationId: ctx.activeOrg.id,
        name,
        domain: body.domain,
        propertyType: body.propertyType,
        city: body.city,
        directBookingUrl: body.directBookingUrl,
      });

      const properties = [...ctx.properties, created];
      const activeOrg = { ...ctx.activeOrg, propertyCount: properties.length };
      const organizations = ctx.organizations.map((o) => (o.id === activeOrg.id ? activeOrg : o));
      return NextResponse.json({ ...ctx, organizations, activeOrg, properties }, { headers: { "cache-control": "no-store" } });
    }

    return NextResponse.json({ error: "Aksi tenant tidak dikenal." }, { status: 400 });
  } catch (error) {
    if (error instanceof GoogleError) {
      return NextResponse.json({ code: error.code, error: error.message }, { status: 401 });
    }
    console.error(error);
    return NextResponse.json({ error: "Gagal memproses permintaan tenant." }, { status: 500 });
  }
}
