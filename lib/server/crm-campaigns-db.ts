import {
  CAMPAIGN_CHANNELS,
  CAMPAIGN_TEMPLATES,
  filterGuestsBySegment,
  GUEST_SEGMENTS,
  GUEST_SOURCES,
  inferGuestSegment,
  parseGuestsCsv,
  type CampaignChannel,
  type CampaignStatus,
  type CampaignTemplateType,
  type GuestProfile,
  type GuestSegment,
  type GuestSource,
  type HospitalityCampaign,
} from "../crm-campaigns.ts";
import { getNeonSql, isNeonConfigured } from "./neon.ts";

function mapGuest(r: Record<string, unknown>): GuestProfile {
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    fullName: String(r.full_name),
    email: r.email ? String(r.email) : null,
    whatsapp: r.whatsapp ? String(r.whatsapp) : null,
    source: (r.source as GuestSource) || "manual",
    segment: (r.segment as GuestSegment) || "leisure",
    tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
    totalStays: Number(r.total_stays ?? 0),
    totalSpendIdr: Number(r.total_spend_idr ?? 0),
    lastStayDate: r.last_stay_date ? String(r.last_stay_date) : null,
    preferences: r.preferences ? String(r.preferences) : null,
    createdAt: String(r.created_at),
  };
}

export async function listGuests(organizationId: string): Promise<GuestProfile[]> {
  if (!isNeonConfigured()) return [];
  const sql = getNeonSql();
  const rows = await sql`
    SELECT
      id, organization_id, full_name, email, whatsapp,
      source::text AS source, segment::text AS segment, tags,
      total_stays, total_spend_idr, last_stay_date::text AS last_stay_date,
      preferences, created_at::text AS created_at
    FROM public.guests
    WHERE organization_id = ${organizationId}::uuid
    ORDER BY total_spend_idr DESC, updated_at DESC
    LIMIT 200
  `;
  return rows.map((r) => mapGuest(r as Record<string, unknown>));
}

export async function upsertGuest(input: {
  organizationId: string;
  fullName: string;
  email?: string | null;
  whatsapp?: string | null;
  source?: string;
  segment?: string;
  tags?: string[];
  totalStays?: number;
  totalSpendIdr?: number;
  lastStayDate?: string | null;
  preferences?: string | null;
}): Promise<GuestProfile> {
  const sql = getNeonSql();
  const source = input.source && (GUEST_SOURCES as readonly string[]).includes(input.source) ? input.source : "manual";
  const segment =
    input.segment && (GUEST_SEGMENTS as readonly string[]).includes(input.segment)
      ? input.segment
      : inferGuestSegment({
          totalStays: input.totalStays,
          totalSpendIdr: input.totalSpendIdr,
          textHint: input.preferences,
        });
  const wa = input.whatsapp?.trim() || null;
  const email = input.email?.trim() || null;
  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 12);

  if (wa) {
    const rows = await sql`
      INSERT INTO public.guests (
        organization_id, full_name, email, whatsapp, source, segment, tags,
        total_stays, total_spend_idr, last_stay_date, preferences
      ) VALUES (
        ${input.organizationId}::uuid,
        ${input.fullName.trim().slice(0, 140)},
        ${email},
        ${wa},
        ${source}::public.guest_source,
        ${segment}::public.guest_segment,
        ${tags},
        ${Math.max(0, Math.floor(input.totalStays ?? 0))},
        ${Math.max(0, Math.round(input.totalSpendIdr ?? 0))},
        ${input.lastStayDate || null}::date,
        ${input.preferences?.trim().slice(0, 500) || null}
      )
      ON CONFLICT (organization_id, whatsapp) WHERE whatsapp IS NOT NULL AND length(trim(whatsapp)) > 0
      DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = COALESCE(EXCLUDED.email, public.guests.email),
        segment = EXCLUDED.segment,
        total_stays = GREATEST(public.guests.total_stays, EXCLUDED.total_stays),
        total_spend_idr = GREATEST(public.guests.total_spend_idr, EXCLUDED.total_spend_idr),
        last_stay_date = COALESCE(EXCLUDED.last_stay_date, public.guests.last_stay_date),
        preferences = COALESCE(EXCLUDED.preferences, public.guests.preferences)
      RETURNING
        id, organization_id, full_name, email, whatsapp,
        source::text AS source, segment::text AS segment, tags,
        total_stays, total_spend_idr, last_stay_date::text AS last_stay_date,
        preferences, created_at::text AS created_at
    `;
    return mapGuest(rows[0] as Record<string, unknown>);
  }

  const rows = await sql`
    INSERT INTO public.guests (
      organization_id, full_name, email, whatsapp, source, segment, tags,
      total_stays, total_spend_idr, last_stay_date, preferences
    ) VALUES (
      ${input.organizationId}::uuid,
      ${input.fullName.trim().slice(0, 140)},
      ${email},
      NULL,
      ${source}::public.guest_source,
      ${segment}::public.guest_segment,
      ${tags},
      ${Math.max(0, Math.floor(input.totalStays ?? 0))},
      ${Math.max(0, Math.round(input.totalSpendIdr ?? 0))},
      ${input.lastStayDate || null}::date,
      ${input.preferences?.trim().slice(0, 500) || null}
    )
    RETURNING
      id, organization_id, full_name, email, whatsapp,
      source::text AS source, segment::text AS segment, tags,
      total_stays, total_spend_idr, last_stay_date::text AS last_stay_date,
      preferences, created_at::text AS created_at
  `;
  return mapGuest(rows[0] as Record<string, unknown>);
}

/**
 * Syncs guests automatically from Phase 3 Direct Bookings and Phase 2 Concierge Leads.
 */
export async function syncGuestsFromPlatform(organizationId: string): Promise<number> {
  if (!isNeonConfigured()) return 0;
  const sql = getNeonSql();
  let synced = 0;

  const bookingRows = await sql`
    SELECT
      guest_whatsapp,
      max(guest_name) AS full_name,
      max(guest_email) AS email,
      count(*)::int AS total_stays,
      coalesce(sum(total_amount_idr), 0)::int AS total_spend_idr,
      max(check_in_date)::text AS last_stay_date,
      string_agg(coalesce(notes, ''), ' ') AS combined_notes
    FROM public.bookings
    WHERE organization_id = ${organizationId}::uuid AND status <> 'cancelled'
    GROUP BY guest_whatsapp
  `;

  for (const row of bookingRows) {
    await upsertGuest({
      organizationId,
      fullName: String(row.full_name),
      email: row.email ? String(row.email) : null,
      whatsapp: String(row.guest_whatsapp),
      source: "direct_booking",
      totalStays: Number(row.total_stays ?? 1),
      totalSpendIdr: Number(row.total_spend_idr ?? 0),
      lastStayDate: row.last_stay_date ? String(row.last_stay_date) : null,
      preferences: row.combined_notes ? String(row.combined_notes).trim() || null : null,
    });
    synced++;
  }

  const leadRows = await sql`
    SELECT guest_name, guest_contact, inquiry_summary
    FROM public.concierge_leads
    WHERE organization_id = ${organizationId}::uuid
    ORDER BY created_at DESC
    LIMIT 100
  `;

  for (const lead of leadRows) {
    const contact = String(lead.guest_contact ?? "").trim();
    const isEmail = contact.includes("@");
    await upsertGuest({
      organizationId,
      fullName: String(lead.guest_name || "Calon Tamu"),
      email: isEmail ? contact : null,
      whatsapp: isEmail ? null : contact,
      source: "concierge",
      preferences: String(lead.inquiry_summary ?? "").slice(0, 300),
    });
    synced++;
  }

  return synced;
}

export async function importGuestsFromCsv(organizationId: string, csvText: string): Promise<number> {
  const parsed = parseGuestsCsv(csvText);
  let imported = 0;
  for (const g of parsed) {
    await upsertGuest({
      organizationId,
      fullName: g.fullName,
      email: g.email,
      whatsapp: g.whatsapp,
      source: "csv_import",
      segment: g.segment,
      preferences: g.preferences,
    });
    imported++;
  }
  return imported;
}

export async function updateGuestSegment(
  organizationId: string,
  id: string,
  segment: string,
  preferences?: string
): Promise<void> {
  if (!(GUEST_SEGMENTS as readonly string[]).includes(segment)) return;
  const sql = getNeonSql();
  await sql`
    UPDATE public.guests
    SET
      segment = ${segment}::public.guest_segment,
      preferences = COALESCE(${preferences ?? null}, preferences)
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}

export async function deleteGuest(organizationId: string, id: string): Promise<void> {
  const sql = getNeonSql();
  await sql`
    DELETE FROM public.guests
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}

// ============================================================================
// Phase 5: Hospitality Campaigns
// ============================================================================

function mapCampaign(r: Record<string, unknown>): HospitalityCampaign {
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    name: String(r.name),
    templateType: (r.template_type as CampaignTemplateType) || "custom",
    channel: (r.channel as CampaignChannel) || "whatsapp",
    targetSegment: String(r.target_segment || "all"),
    subject: r.subject ? String(r.subject) : null,
    messageBody: String(r.message_body),
    scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
    status: (r.status as CampaignStatus) || "draft",
    recipientsCount: Number(r.recipients_count ?? 0),
    conversionsCount: Number(r.conversions_count ?? 0),
    sentAt: r.sent_at ? String(r.sent_at) : null,
    createdAt: String(r.created_at),
  };
}

export async function listCampaigns(organizationId: string): Promise<HospitalityCampaign[]> {
  if (!isNeonConfigured()) return [];
  const sql = getNeonSql();
  const rows = await sql`
    SELECT
      id, organization_id, name, template_type::text AS template_type,
      channel::text AS channel, target_segment, subject, message_body,
      scheduled_at::text AS scheduled_at, status::text AS status,
      recipients_count, conversions_count, sent_at::text AS sent_at,
      created_at::text AS created_at
    FROM public.campaigns
    WHERE organization_id = ${organizationId}::uuid
    ORDER BY created_at DESC
    LIMIT 100
  `;
  return rows.map((r) => mapCampaign(r as Record<string, unknown>));
}

export async function createCampaign(input: {
  organizationId: string;
  name: string;
  templateType: string;
  channel: string;
  targetSegment: string;
  subject?: string;
  messageBody: string;
  scheduledAt?: string;
}): Promise<HospitalityCampaign> {
  const sql = getNeonSql();
  const templateType = (CAMPAIGN_TEMPLATES as readonly string[]).includes(input.templateType)
    ? input.templateType
    : "custom";
  const channel = (CAMPAIGN_CHANNELS as readonly string[]).includes(input.channel) ? input.channel : "whatsapp";
  const status: CampaignStatus = input.scheduledAt?.trim() ? "scheduled" : "draft";

  const guests = await listGuests(input.organizationId);
  const recipients = filterGuestsBySegment(guests, input.targetSegment).length;

  const rows = await sql`
    INSERT INTO public.campaigns (
      organization_id, name, template_type, channel, target_segment,
      subject, message_body, scheduled_at, status, recipients_count
    ) VALUES (
      ${input.organizationId}::uuid,
      ${input.name.trim().slice(0, 160)},
      ${templateType}::public.campaign_template,
      ${channel}::public.campaign_channel,
      ${input.targetSegment || "all"},
      ${input.subject?.trim().slice(0, 200) || null},
      ${input.messageBody.trim().slice(0, 4000)},
      ${input.scheduledAt?.trim() || null}::timestamptz,
      ${status}::public.campaign_status,
      ${recipients}
    )
    RETURNING
      id, organization_id, name, template_type::text AS template_type,
      channel::text AS channel, target_segment, subject, message_body,
      scheduled_at::text AS scheduled_at, status::text AS status,
      recipients_count, conversions_count, sent_at::text AS sent_at,
      created_at::text AS created_at
  `;
  return mapCampaign(rows[0] as Record<string, unknown>);
}

export async function updateCampaignAction(
  organizationId: string,
  id: string,
  action: "mark_sent" | "add_conversion"
): Promise<void> {
  const sql = getNeonSql();
  if (action === "mark_sent") {
    const campRows = await sql`
      SELECT target_segment FROM public.campaigns
      WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
      LIMIT 1
    `;
    const targetSegment = String(campRows[0]?.target_segment ?? "all");
    const guests = await listGuests(organizationId);
    const recipients = filterGuestsBySegment(guests, targetSegment).length;

    await sql`
      UPDATE public.campaigns
      SET status = 'sent', sent_at = now(), recipients_count = GREATEST(recipients_count, ${recipients})
      WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
    `;
    return;
  }

  await sql`
    UPDATE public.campaigns
    SET conversions_count = conversions_count + 1
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}

export async function deleteCampaign(organizationId: string, id: string): Promise<void> {
  const sql = getNeonSql();
  await sql`
    DELETE FROM public.campaigns
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}
