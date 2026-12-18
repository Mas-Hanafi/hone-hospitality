"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, ExternalLink, Megaphone, Plus, Send, Trash2, TrendingUp } from "lucide-react";
import { EmptyState, Kpi, PanelHeading } from "@/components/ui";
import { buildPublicBookingUrl } from "@/lib/booking";
import { buildWhatsAppHandoffUrl } from "@/lib/concierge";
import {
  CAMPAIGN_TEMPLATES,
  computeCampaignConversionRate,
  filterGuestsBySegment,
  GUEST_SEGMENTS,
  HOSPITALITY_CAMPAIGN_TEMPLATES,
  renderCampaignMessage,
  type CampaignChannel,
  type CampaignTemplateType,
  type GuestProfile,
  type HospitalityCampaign,
} from "@/lib/crm-campaigns";
import { DEMO_CAMPAIGNS, DEMO_GUESTS, DEMO_ORG_SLUG } from "@/lib/demo-hospitality";
import { useLocale } from "@/lib/i18n";
import type { Site } from "@/lib/workspace";

export function CampaignsPanel({
  site,
  demo,
  notify,
}: {
  site: Site;
  demo: boolean;
  notify: (message: string) => void;
}) {
  const { locale, t } = useLocale();
  const [orgSlug, setOrgSlug] = useState(DEMO_ORG_SLUG);
  const [campaigns, setCampaigns] = useState<HospitalityCampaign[]>(() => (demo ? DEMO_CAMPAIGNS : []));
  const [guests, setGuests] = useState<GuestProfile[]>(() => (demo ? DEMO_GUESTS : []));
  const [usingDummy, setUsingDummy] = useState(demo);
  const [busy, setBusy] = useState(false);

  const [templateType, setTemplateType] = useState<CampaignTemplateType>("low_season_promo");
  const [channel, setChannel] = useState<CampaignChannel>("whatsapp");
  const [targetSegment, setTargetSegment] = useState<string>("all");
  const [name, setName] = useState("Promo Staycation Weekday Bulan Ini");
  const [subject, setSubject] = useState(HOSPITALITY_CAMPAIGN_TEMPLATES.low_season_promo.defaultSubject);
  const [messageBody, setMessageBody] = useState(HOSPITALITY_CAMPAIGN_TEMPLATES.low_season_promo.defaultBody);
  const [scheduledAt, setScheduledAt] = useState("");

  useEffect(() => {
    if (demo) return;
    fetch("/api/campaigns", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { neonConnected?: boolean; orgSlug?: string; campaigns?: HospitalityCampaign[]; guests?: GuestProfile[] } | null) => {
        if (data && !data.neonConnected) {
          setUsingDummy(true);
          setOrgSlug(DEMO_ORG_SLUG);
          setCampaigns(DEMO_CAMPAIGNS);
          setGuests(DEMO_GUESTS);
          return;
        }
        if (data?.orgSlug) setOrgSlug(data.orgSlug);
        if (data?.campaigns) setCampaigns(data.campaigns);
        if (data?.guests) setGuests(data.guests);
      })
      .catch(() => {});
  }, [demo]);

  function applyTemplate(nextType: CampaignTemplateType) {
    setTemplateType(nextType);
    const preset = HOSPITALITY_CAMPAIGN_TEMPLATES[nextType];
    setSubject(preset.defaultSubject);
    setMessageBody(preset.defaultBody);
    setTargetSegment(preset.recommendedSegment);
    setName(locale === "id" ? preset.labelId : preset.labelEn);
  }

  const bookingUrl = buildPublicBookingUrl(
    typeof window !== "undefined" ? window.location.origin : "https://hone-seo-dashboard.vercel.app",
    orgSlug
  );

  const matchedAudience = useMemo(() => filterGuestsBySegment(guests, targetSegment), [guests, targetSegment]);

  const previewText = useMemo(
    () =>
      renderCampaignMessage(messageBody, {
        guestName: matchedAudience[0]?.fullName || "Budi",
        propertyName: site.name,
        bookingUrl,
      }),
    [messageBody, matchedAudience, site.name, bookingUrl]
  );

  async function saveCampaign(e: FormEvent) {
    e.preventDefault();
    if (usingDummy) {
      setCampaigns((prev) => [
        {
          id: `demo-camp-${Date.now()}`,
          organizationId: "demo-org",
          name,
          templateType,
          channel,
          targetSegment,
          subject,
          messageBody,
          scheduledAt: scheduledAt || null,
          status: scheduledAt ? "scheduled" : "draft",
          recipientsCount: matchedAudience.length,
          conversionsCount: 0,
          sentAt: null,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      notify(t("Demo campaign added (not persisted).", "Kampanye demo ditambahkan (sementara)."));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          templateType,
          channel,
          targetSegment,
          subject,
          messageBody,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as { campaign?: HospitalityCampaign; error?: string } | null;
      if (!res.ok || !json?.campaign) return notify(json?.error || t("Could not save campaign.", "Gagal menyimpan kampanye."));
      setCampaigns((prev) => [json.campaign!, ...prev]);
      notify(t("Campaign saved to Neon.", "Kampanye disimpan ke Neon."));
    } finally {
      setBusy(false);
    }
  }

  async function runAction(id: string, action: "mark_sent" | "add_conversion") {
    if (demo) return;
    const res = await fetch("/api/campaigns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const json = (await res.json().catch(() => null)) as { campaigns?: HospitalityCampaign[] } | null;
    if (res.ok && json?.campaigns) {
      setCampaigns(json.campaigns);
      notify(
        action === "mark_sent"
          ? t("Campaign marked as SENT.", "Kampanye ditandai TERKIRIM.")
          : t("+1 booking conversion recorded!", "+1 konversi booking dicatat!")
      );
    }
  }

  async function removeCampaign(id: string) {
    if (demo) return;
    const res = await fetch(`/api/campaigns?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
      notify(t("Campaign removed.", "Kampanye dihapus."));
    }
  }

  const sentCount = campaigns.filter((c) => c.status === "sent").length;
  const totalRecipients = campaigns.reduce((sum, c) => sum + c.recipientsCount, 0);
  const totalConversions = campaigns.reduce((sum, c) => sum + c.conversionsCount, 0);

  return (
    <>
      <dl className="kpi-grid">
        <Kpi title={t("Total campaigns", "Total kampanye")} value={String(campaigns.length)} change={undefined} />
        <Kpi title={t("Sent broadcasts", "Terkirim")} value={String(sentCount)} change={undefined} />
        <Kpi title={t("Total recipients", "Total penerima")} value={String(totalRecipients)} change={undefined} />
        <Kpi
          title={t("Conversions (rate)", "Konversi booking")}
          value={`${totalConversions} (${computeCampaignConversionRate(totalRecipients, totalConversions)}%)`}
          change={undefined}
        />
      </dl>

      <div className="two-columns">
        <section className="panel">
          <PanelHeading
            title={t("Create hospitality campaign", "Buat kampanye WhatsApp / Email")}
            note={t("Pick a proven hospitality template, target a CRM segment, and link directly to /book/[orgSlug].", "Pilih template hospitality siap pakai, target segmen CRM, dan arahkan langsung ke /book/[orgSlug].")}
          />
          <form className="modal-form" onSubmit={saveCampaign}>
            <label className="field">
              <span>{t("Hospitality template", "Template hospitality")}</span>
              <select value={templateType} onChange={(e) => applyTemplate(e.target.value as CampaignTemplateType)}>
                {CAMPAIGN_TEMPLATES.map((tpl) => (
                  <option key={tpl} value={tpl}>
                    {locale === "id" ? HOSPITALITY_CAMPAIGN_TEMPLATES[tpl].labelId : HOSPITALITY_CAMPAIGN_TEMPLATES[tpl].labelEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("Campaign name", "Nama kampanye")}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <div className="two-columns">
              <label className="field">
                <span>{t("Channel", "Kanal")}</span>
                <select value={channel} onChange={(e) => setChannel(e.target.value as CampaignChannel)}>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                </select>
              </label>
              <label className="field">
                <span>{t("Target CRM segment", "Target segmen CRM")} ({matchedAudience.length})</span>
                <select value={targetSegment} onChange={(e) => setTargetSegment(e.target.value)}>
                  <option value="all">{t("All guests", "Semua tamu")}</option>
                  {GUEST_SEGMENTS.map((seg) => (
                    <option key={seg} value={seg}>{seg.toUpperCase()}</option>
                  ))}
                </select>
              </label>
            </div>
            {channel === "email" && (
              <label className="field">
                <span>{t("Email subject", "Subjek email")}</span>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} />
              </label>
            )}
            <label className="field">
              <span>{t("Message body", "Isi pesan")} (<code>{"{{guest_name}}"}</code>, <code>{"{{property_name}}"}</code>, <code>{"{{booking_url}}"}</code>)</span>
              <textarea rows={4} value={messageBody} onChange={(e) => setMessageBody(e.target.value)} required />
            </label>
            <label className="field">
              <span>{t("Schedule send time (optional)", "Jadwalkan kirim (opsional)")}</span>
              <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            </label>
            <div style={{ padding: "10px 12px", borderRadius: "8px", background: "var(--bg)", border: "1px solid var(--line)", fontSize: "13px" }}>
              <strong>{t("Live preview", "Pratinjau pesan")}:</strong>
              <p style={{ marginTop: "4px", whiteSpace: "pre-wrap", color: "var(--muted)" }}>{previewText}</p>
            </div>
            <button type="submit" className="button button-primary" disabled={busy}>
              <Plus size={15} aria-hidden="true" /> {t("Save campaign", "Simpan kampanye")}
            </button>
          </form>
        </section>

        <section className="panel">
          <PanelHeading
            title={t("Scheduled & Sent Campaigns", "Daftar Kampanye & Tracking Konversi")}
            note={t("Launch WhatsApp broadcasts to matched CRM guests and track direct-booking conversions.", "Kirim broadcast WA ke tamu segmen CRM dan catat konversi booking langsung.")}
          />
          {campaigns.length === 0 ? (
            <EmptyState
              title={t("No campaigns yet", "Belum ada kampanye")}
              text={t("Create your first Pre-Arrival, Post-Stay Review, or Low-Season Promo campaign on the left.", "Buat kampanye Pre-Arrival, Post-Stay Review, atau Promo Low Season pertama Anda di sebelah kiri.")}
            />
          ) : (
            <div className="list">
              {campaigns.map((c) => {
                const audience = filterGuestsBySegment(guests, c.targetSegment);
                const firstWa = audience.find((g) => g.whatsapp)?.whatsapp;
                const rendered = renderCampaignMessage(c.messageBody, {
                  guestName: audience[0]?.fullName || "Bapak/Ibu",
                  propertyName: site.name,
                  bookingUrl,
                });
                return (
                  <div className="list-row" key={c.id}>
                    <div className="list-main">
                      <strong>
                        <Megaphone size={14} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "5px" }} />
                        {c.name} <span className={`tag ${c.status === "sent" ? "tag-good" : ""}`}>{c.status.toUpperCase()}</span>
                      </strong>
                      <span>
                        {c.channel.toUpperCase()} · {t("Segment", "Segmen")}: <strong>{c.targetSegment}</strong> · {c.recipientsCount}{" "}
                        {t("recipients", "penerima")} · <strong>{c.conversionsCount}</strong> {t("conversions", "konversi")} (
                        {computeCampaignConversionRate(c.recipientsCount, c.conversionsCount)}%)
                      </span>
                    </div>
                    <div className="row-actions">
                      {firstWa && c.channel === "whatsapp" && (
                        <a
                          className="button button-secondary button-compact"
                          href={buildWhatsAppHandoffUrl(firstWa, rendered)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Send size={13} aria-hidden="true" /> WA <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      )}
                      {c.status !== "sent" && (
                        <button type="button" className="button button-primary button-compact" onClick={() => runAction(c.id, "mark_sent")}>
                          <CheckCircle2 size={13} aria-hidden="true" /> {t("Mark sent", "Tandai terkirim")}
                        </button>
                      )}
                      <button type="button" className="button button-secondary button-compact" onClick={() => runAction(c.id, "add_conversion")}>
                        <TrendingUp size={13} aria-hidden="true" /> +1 Booked
                      </button>
                      <button type="button" className="icon-button row-delete" onClick={() => removeCampaign(c.id)} aria-label={`Delete ${c.name}`}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
