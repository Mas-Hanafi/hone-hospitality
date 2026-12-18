import {
  KB_CATEGORIES,
  LEAD_CHANNELS,
  LEAD_STATUSES,
  type ConciergeLead,
  type KbCategory,
  type KbItem,
  type LeadChannel,
  type LeadStatus,
} from "../concierge.ts";
import { getNeonSql, isNeonConfigured } from "./neon.ts";

export type PublicConciergeOrg = {
  id: string;
  name: string;
  slug: string;
  directBookingUrl: string | null;
  whatsappNumber: string | null;
};

export async function findPublicOrgBySlug(slug: string): Promise<PublicConciergeOrg | null> {
  if (!isNeonConfigured()) return null;
  const clean = slug.trim().toLowerCase();
  if (!clean) return null;
  const sql = getNeonSql();
  const rows = await sql`
    SELECT
      o.id,
      o.name,
      o.slug,
      (SELECT p.direct_booking_url FROM public.properties p WHERE p.organization_id = o.id AND p.direct_booking_url IS NOT NULL ORDER BY p.created_at ASC LIMIT 1) AS direct_booking_url,
      (SELECT p.whatsapp_number FROM public.properties p WHERE p.organization_id = o.id AND p.whatsapp_number IS NOT NULL ORDER BY p.created_at ASC LIMIT 1) AS whatsapp_number
    FROM public.organizations o
    WHERE o.slug = ${clean}
    LIMIT 1
  `;
  if (!rows.length) return null;
  const r = rows[0];
  return {
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    directBookingUrl: r.direct_booking_url ? String(r.direct_booking_url) : null,
    whatsappNumber: r.whatsapp_number ? String(r.whatsapp_number) : null,
  };
}

export async function findFirstPublicOrg(): Promise<PublicConciergeOrg | null> {
  if (!isNeonConfigured()) return null;
  const sql = getNeonSql();
  const rows = await sql`
    SELECT
      o.id,
      o.name,
      o.slug,
      (SELECT p.direct_booking_url FROM public.properties p WHERE p.organization_id = o.id AND p.direct_booking_url IS NOT NULL ORDER BY p.created_at ASC LIMIT 1) AS direct_booking_url,
      (SELECT p.whatsapp_number FROM public.properties p WHERE p.organization_id = o.id AND p.whatsapp_number IS NOT NULL ORDER BY p.created_at ASC LIMIT 1) AS whatsapp_number
    FROM public.organizations o
    ORDER BY o.created_at ASC
    LIMIT 1
  `;
  if (!rows.length) return null;
  const r = rows[0];
  return {
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    directBookingUrl: r.direct_booking_url ? String(r.direct_booking_url) : null,
    whatsappNumber: r.whatsapp_number ? String(r.whatsapp_number) : null,
  };
}

export async function listKbItems(organizationId: string): Promise<KbItem[]> {
  if (!isNeonConfigured()) return [];
  const sql = getNeonSql();
  const rows = await sql`
    SELECT id, organization_id, property_id, category::text AS category, title, content, is_active, created_at::text AS created_at
    FROM public.concierge_kb_items
    WHERE organization_id = ${organizationId}::uuid
    ORDER BY created_at DESC
  `;
  return rows.map((r) => ({
    id: String(r.id),
    organizationId: String(r.organization_id),
    propertyId: r.property_id ? String(r.property_id) : null,
    category: (r.category as KbCategory) || "faq",
    title: String(r.title),
    content: String(r.content),
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? String(r.created_at) : undefined,
  }));
}

export async function createKbItem(input: {
  organizationId: string;
  category: string;
  title: string;
  content: string;
}): Promise<KbItem> {
  const sql = getNeonSql();
  const category = (KB_CATEGORIES as readonly string[]).includes(input.category) ? input.category : "faq";
  const rows = await sql`
    INSERT INTO public.concierge_kb_items (organization_id, category, title, content)
    VALUES (
      ${input.organizationId}::uuid,
      ${category}::public.kb_category,
      ${input.title.trim().slice(0, 160)},
      ${input.content.trim().slice(0, 4000)}
    )
    RETURNING id, organization_id, property_id, category::text AS category, title, content, is_active, created_at::text AS created_at
  `;
  const r = rows[0];
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    propertyId: r.property_id ? String(r.property_id) : null,
    category: r.category as KbCategory,
    title: String(r.title),
    content: String(r.content),
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? String(r.created_at) : undefined,
  };
}

export async function deleteKbItem(organizationId: string, id: string): Promise<void> {
  const sql = getNeonSql();
  await sql`
    DELETE FROM public.concierge_kb_items
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}

export async function listConciergeLeads(organizationId: string): Promise<ConciergeLead[]> {
  if (!isNeonConfigured()) return [];
  const sql = getNeonSql();
  const rows = await sql`
    SELECT
      id, organization_id, property_id, guest_name, guest_contact,
      check_in_date, guests_count, inquiry_summary,
      channel::text AS channel, status::text AS status, needs_handoff,
      created_at::text AS created_at
    FROM public.concierge_leads
    WHERE organization_id = ${organizationId}::uuid
    ORDER BY created_at DESC
    LIMIT 100
  `;
  return rows.map((r) => ({
    id: String(r.id),
    organizationId: String(r.organization_id),
    propertyId: r.property_id ? String(r.property_id) : null,
    guestName: String(r.guest_name),
    guestContact: String(r.guest_contact),
    checkInDate: r.check_in_date ? String(r.check_in_date) : null,
    guestsCount: r.guests_count !== null && r.guests_count !== undefined ? Number(r.guests_count) : null,
    inquirySummary: String(r.inquiry_summary),
    channel: (r.channel as LeadChannel) || "web_widget",
    status: (r.status as LeadStatus) || "new",
    needsHandoff: Boolean(r.needs_handoff),
    createdAt: String(r.created_at),
  }));
}

export async function createConciergeLead(input: {
  organizationId: string;
  guestName?: string;
  guestContact: string;
  checkInDate?: string | null;
  guestsCount?: number | null;
  inquirySummary: string;
  channel?: string;
  needsHandoff?: boolean;
}): Promise<ConciergeLead> {
  const sql = getNeonSql();
  const channel = input.channel && (LEAD_CHANNELS as readonly string[]).includes(input.channel) ? input.channel : "simulator";
  const rows = await sql`
    INSERT INTO public.concierge_leads (
      organization_id, guest_name, guest_contact, check_in_date, guests_count, inquiry_summary, channel, needs_handoff
    ) VALUES (
      ${input.organizationId}::uuid,
      ${(input.guestName ?? "Calon Tamu").trim().slice(0, 120) || "Calon Tamu"},
      ${input.guestContact.trim().slice(0, 160)},
      ${input.checkInDate?.trim() || null},
      ${input.guestsCount && input.guestsCount > 0 ? Math.floor(input.guestsCount) : null},
      ${input.inquirySummary.trim().slice(0, 1000)},
      ${channel}::public.lead_channel,
      ${Boolean(input.needsHandoff)}
    )
    RETURNING
      id, organization_id, property_id, guest_name, guest_contact,
      check_in_date, guests_count, inquiry_summary,
      channel::text AS channel, status::text AS status, needs_handoff,
      created_at::text AS created_at
  `;
  const r = rows[0];
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    propertyId: r.property_id ? String(r.property_id) : null,
    guestName: String(r.guest_name),
    guestContact: String(r.guest_contact),
    checkInDate: r.check_in_date ? String(r.check_in_date) : null,
    guestsCount: r.guests_count !== null && r.guests_count !== undefined ? Number(r.guests_count) : null,
    inquirySummary: String(r.inquiry_summary),
    channel: r.channel as LeadChannel,
    status: r.status as LeadStatus,
    needsHandoff: Boolean(r.needs_handoff),
    createdAt: String(r.created_at),
  };
}

export async function updateConciergeLeadStatus(
  organizationId: string,
  id: string,
  status: string
): Promise<void> {
  if (!(LEAD_STATUSES as readonly string[]).includes(status)) return;
  const sql = getNeonSql();
  await sql`
    UPDATE public.concierge_leads
    SET status = ${status}::public.lead_status
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}
