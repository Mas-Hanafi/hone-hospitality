import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { HONE_SEO_PLANS, type PlanTier } from "../doku.ts";

export type NeonHealth = {
  configured: boolean;
  connected: boolean;
  databaseTime?: string;
  error?: string;
};

export type TenantUser = {
  id: string;
  email: string;
  name: string | null;
};

export type TenantOrg = {
  id: string;
  name: string;
  slug: string;
  role: "owner" | "admin" | "marketing" | "staff";
  seoTier: PlanTier;
  propertyCount: number;
};

export type TenantProperty = {
  id: string;
  organizationId: string;
  name: string;
  domain: string | null;
  propertyType: string;
  city: string | null;
  directBookingUrl: string | null;
};

let cachedSql: NeonQueryFunction<false, false> | null = null;
const inflightEnsure = new Map<string, Promise<{ user: TenantUser; organizations: TenantOrg[] }>>();

export function isNeonConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Returns a cached Neon serverless HTTP SQL client.
 * Uses DATABASE_URL (pooled or direct Neon connection string).
 */
export function getNeonSql(): NeonQueryFunction<false, false> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL is not configured. Set your Neon Postgres connection string in .env.local.");
  }
  if (!cachedSql) {
    cachedSql = neon(url);
  }
  return cachedSql;
}

/**
 * Checks connectivity to Neon Postgres without leaking credentials.
 */
export async function checkNeonHealth(): Promise<NeonHealth> {
  if (!isNeonConfigured()) {
    return { configured: false, connected: false };
  }
  try {
    const sql = getNeonSql();
    const rows = await sql`SELECT now()::text AS now`;
    const now = typeof rows[0]?.now === "string" ? rows[0].now : undefined;
    return { configured: true, connected: true, databaseTime: now };
  } catch (error) {
    return {
      configured: true,
      connected: false,
      error: error instanceof Error ? error.message : "Failed to connect to Neon Postgres.",
    };
  }
}

function slugifyOrg(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "hone-org";
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base}-${suffix}`;
}

/**
 * Ensures a user exists in Neon `public.users` and has at least one organization + free SEO subscription.
 */
export async function ensureUserAndOrgs(input: {
  email: string;
  name?: string | null;
  googleSub?: string | null;
}): Promise<{ user: TenantUser; organizations: TenantOrg[] }> {
  const email = input.email.trim().toLowerCase();
  const pending = inflightEnsure.get(email);
  if (pending) return pending;

  const task = (async () => {
    const sql = getNeonSql();
    const name = input.name?.trim() || email.split("@")[0] || "H One Owner";

    const userRows = await sql`
      INSERT INTO public.users (email, name, google_sub, email_verified_at)
      VALUES (${email}, ${name}, ${input.googleSub ?? null}, now())
      ON CONFLICT (email) DO UPDATE SET
        name = COALESCE(EXCLUDED.name, public.users.name),
        google_sub = COALESCE(EXCLUDED.google_sub, public.users.google_sub)
      RETURNING id, email, name
    `;
    const user = userRows[0] as TenantUser;

    let organizations = await listOrganizationsForUser(user.id);
    if (organizations.length === 0) {
      await createOrganizationForUser(user.id, "H One Hospitality", `hone-default-${user.id.slice(0, 8)}`);
      organizations = await listOrganizationsForUser(user.id);
    }
    return { user, organizations };
  })();

  inflightEnsure.set(email, task);
  try {
    return await task;
  } finally {
    inflightEnsure.delete(email);
  }
}

export async function listOrganizationsForUser(userId: string): Promise<TenantOrg[]> {
  const sql = getNeonSql();
  const rows = await sql`
    SELECT
      o.id,
      o.name,
      o.slug,
      m.role,
      COALESCE(s.tier::text, 'free') AS seo_tier,
      (SELECT count(*)::int FROM public.properties p WHERE p.organization_id = o.id) AS property_count
    FROM public.organization_members m
    JOIN public.organizations o ON o.id = m.organization_id
    LEFT JOIN public.subscriptions s ON s.organization_id = o.id AND s.product = 'seo'
    WHERE m.user_id = ${userId}::uuid
    ORDER BY o.created_at ASC
  `;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    role: r.role as TenantOrg["role"],
    seoTier: (r.seo_tier as PlanTier) || "free",
    propertyCount: Number(r.property_count ?? 0),
  }));
}

export async function createOrganizationForUser(userId: string, name: string, fixedSlug?: string): Promise<TenantOrg> {
  const sql = getNeonSql();
  const cleanName = name.trim().slice(0, 120);
  const slug = fixedSlug || slugifyOrg(cleanName);

  const orgRows = await sql`
    INSERT INTO public.organizations (name, slug, created_by)
    VALUES (${cleanName}, ${slug}, ${userId}::uuid)
    ON CONFLICT (slug) DO UPDATE SET name = public.organizations.name
    RETURNING id, name, slug
  `;
  const org = orgRows[0] as { id: string; name: string; slug: string };

  await sql`
    INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES (${org.id}::uuid, ${userId}::uuid, 'owner')
    ON CONFLICT (organization_id, user_id) DO NOTHING
  `;

  await sql`
    INSERT INTO public.subscriptions (organization_id, product, tier, status, billing_provider, limits)
    VALUES (
      ${org.id}::uuid,
      'seo',
      'free',
      'active',
      'doku',
      ${JSON.stringify(HONE_SEO_PLANS.free.limits)}::jsonb
    )
    ON CONFLICT (organization_id, product) DO NOTHING
  `;

  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    role: "owner",
    seoTier: "free",
    propertyCount: 0,
  };
}

export async function listPropertiesForOrg(organizationId: string): Promise<TenantProperty[]> {
  const sql = getNeonSql();
  const rows = await sql`
    SELECT id, organization_id, name, domain, property_type::text AS property_type, city, direct_booking_url
    FROM public.properties
    WHERE organization_id = ${organizationId}::uuid
    ORDER BY created_at ASC
  `;
  return rows.map((r) => ({
    id: String(r.id),
    organizationId: String(r.organization_id),
    name: String(r.name),
    domain: r.domain ? String(r.domain) : null,
    propertyType: String(r.property_type),
    city: r.city ? String(r.city) : null,
    directBookingUrl: r.direct_booking_url ? String(r.direct_booking_url) : null,
  }));
}

export async function createPropertyForOrg(input: {
  organizationId: string;
  name: string;
  domain?: string;
  propertyType?: string;
  city?: string;
  directBookingUrl?: string;
}): Promise<TenantProperty> {
  const sql = getNeonSql();
  const allowedTypes = new Set(["hotel", "resort", "villa", "glamping", "guesthouse", "restaurant", "destination_park", "other"]);
  const propertyType = input.propertyType && allowedTypes.has(input.propertyType) ? input.propertyType : "resort";

  const rows = await sql`
    INSERT INTO public.properties (organization_id, name, domain, property_type, city, direct_booking_url)
    VALUES (
      ${input.organizationId}::uuid,
      ${input.name.trim().slice(0, 140)},
      ${input.domain?.trim() || null},
      ${propertyType}::public.property_type,
      ${input.city?.trim() || null},
      ${input.directBookingUrl?.trim() || null}
    )
    RETURNING id, organization_id, name, domain, property_type::text AS property_type, city, direct_booking_url
  `;
  const r = rows[0];
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    name: String(r.name),
    domain: r.domain ? String(r.domain) : null,
    propertyType: String(r.property_type),
    city: r.city ? String(r.city) : null,
    directBookingUrl: r.direct_booking_url ? String(r.direct_booking_url) : null,
  };
}

export type PaymentTransactionInput = {
  organizationId: string;
  invoiceNumber: string;
  product: "seo" | "concierge" | "booking" | "crm" | "campaigns";
  targetTier: "free" | "starter" | "pro" | "group";
  amountIdr: number;
  paymentUrl?: string;
};

/**
 * Records a pending DOKU checkout invoice in Neon Postgres when DATABASE_URL is configured.
 */
export async function recordPendingDokuTransaction(input: PaymentTransactionInput): Promise<void> {
  if (!isNeonConfigured()) return;
  const sql = getNeonSql();
  await sql`
    INSERT INTO public.payment_transactions (
      organization_id, provider, invoice_number, product, target_tier, amount_idr, currency, status, payment_url
    ) VALUES (
      ${input.organizationId}::uuid,
      'doku',
      ${input.invoiceNumber},
      ${input.product},
      ${input.targetTier},
      ${input.amountIdr},
      'IDR',
      'pending',
      ${input.paymentUrl ?? null}
    )
    ON CONFLICT (invoice_number) DO NOTHING
  `;
}

/**
 * Idempotently marks a DOKU invoice as paid and activates/upgrades the tenant subscription.
 */
export async function markDokuTransactionPaid(
  invoiceNumber: string,
  limits: Record<string, number>,
  rawWebhook: unknown
): Promise<{ updated: boolean; organizationId?: string; targetTier?: string }> {
  if (!isNeonConfigured()) return { updated: false };
  const sql = getNeonSql();

  const txRows = await sql`
    UPDATE public.payment_transactions
    SET status = 'paid', paid_at = now(), raw_webhook = ${JSON.stringify(rawWebhook)}::jsonb
    WHERE invoice_number = ${invoiceNumber} AND status <> 'paid'
    RETURNING organization_id, product, target_tier
  `;

  if (!txRows.length) {
    return { updated: false };
  }

  const row = txRows[0] as { organization_id: string; product: string; target_tier: string };
  await sql`
    INSERT INTO public.subscriptions (
      organization_id, product, tier, status, billing_provider,
      current_period_start, current_period_end, limits
    ) VALUES (
      ${row.organization_id}::uuid,
      ${row.product}::public.hone_product,
      ${row.target_tier}::public.plan_tier,
      'active',
      'doku',
      now(),
      now() + interval '30 days',
      ${JSON.stringify(limits)}::jsonb
    )
    ON CONFLICT (organization_id, product) DO UPDATE SET
      tier = EXCLUDED.tier,
      status = 'active',
      billing_provider = 'doku',
      current_period_start = now(),
      current_period_end = now() + interval '30 days',
      limits = EXCLUDED.limits
  `;

  return { updated: true, organizationId: row.organization_id, targetTier: row.target_tier };
}
