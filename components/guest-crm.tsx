"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ExternalLink, Plus, RefreshCw, Trash2, Upload, Users } from "lucide-react";
import { EmptyState, Kpi, PanelHeading } from "@/components/ui";
import { buildWhatsAppHandoffUrl } from "@/lib/concierge";
import { GUEST_SEGMENTS, type GuestProfile, type GuestSegment } from "@/lib/crm-campaigns";
import { DEMO_GUESTS } from "@/lib/demo-hospitality";
import { formatIdr } from "@/lib/entitlements";
import { useLocale } from "@/lib/i18n";
import type { Site } from "@/lib/workspace";

const SEGMENT_LABELS: Record<GuestSegment, { en: string; id: string }> = {
  vip: { en: "VIP", id: "VIP" },
  repeat_guest: { en: "Repeat Guest", id: "Repeat Guest" },
  family: { en: "Family", id: "Keluarga" },
  corporate_mice: { en: "Corporate / MICE", id: "Corporate / MICE" },
  wedding: { en: "Wedding", id: "Wedding" },
  leisure: { en: "Leisure", id: "Leisure" },
};

export function GuestCrmPanel({
  site,
  demo,
  notify,
}: {
  site: Site;
  demo: boolean;
  notify: (message: string) => void;
}) {
  const { locale, t } = useLocale();
  const [guests, setGuests] = useState<GuestProfile[]>(() => (demo ? DEMO_GUESTS : []));
  const [usingDummy, setUsingDummy] = useState(demo);
  const [segmentFilter, setSegmentFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);
  const csvRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (demo) return;
    fetch("/api/crm/guests", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { neonConnected?: boolean; guests?: GuestProfile[] } | null) => {
        if (data && !data.neonConnected) {
          setUsingDummy(true);
          setGuests(DEMO_GUESTS);
          return;
        }
        if (data?.guests) setGuests(data.guests);
      })
      .catch(() => {});
  }, [demo]);

  async function syncFromPlatform() {
    if (demo) return notify(t("Disabled in demo mode.", "Nonaktif di mode demo."));
    setBusy(true);
    try {
      const res = await fetch("/api/crm/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const json = (await res.json().catch(() => null)) as { synced?: number; guests?: GuestProfile[]; error?: string } | null;
      if (!res.ok) return notify(json?.error || t("Sync failed.", "Sinkronisasi gagal."));
      if (json?.guests) setGuests(json.guests);
      notify(t(`Synced ${json?.synced ?? 0} guest records from Bookings & Concierge.`, `${json?.synced ?? 0} data tamu disinkronkan dari Direct Booking & Concierge.`));
    } finally {
      setBusy(false);
    }
  }

  async function addGuest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (usingDummy) {
      setGuests((prev) => [
        {
          id: `demo-guest-${Date.now()}`,
          organizationId: "demo-org",
          fullName: String(fd.get("fullName") ?? "").trim(),
          email: String(fd.get("email") ?? "").trim() || null,
          whatsapp: String(fd.get("whatsapp") ?? "").trim() || null,
          source: "manual",
          segment: String(fd.get("segment") ?? "leisure") as GuestSegment,
          tags: [],
          totalStays: 0,
          totalSpendIdr: 0,
          lastStayDate: null,
          preferences: String(fd.get("preferences") ?? "").trim() || null,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      form.reset();
      notify(t("Added to demo Guest CRM (not persisted).", "Ditambahkan ke Guest CRM demo (sementara)."));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/crm/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          fullName: String(fd.get("fullName") ?? "").trim(),
          email: String(fd.get("email") ?? "").trim(),
          whatsapp: String(fd.get("whatsapp") ?? "").trim(),
          segment: String(fd.get("segment") ?? "leisure"),
          preferences: String(fd.get("preferences") ?? "").trim(),
        }),
      });
      const json = (await res.json().catch(() => null)) as { guest?: GuestProfile; error?: string } | null;
      if (!res.ok || !json?.guest) return notify(json?.error || t("Failed to save guest.", "Gagal menyimpan profil tamu."));
      setGuests((prev) => [json.guest!, ...prev.filter((g) => g.id !== json.guest!.id)]);
      form.reset();
      notify(t("Guest profile saved to Neon CRM.", "Profil tamu disimpan ke Neon CRM."));
    } finally {
      setBusy(false);
    }
  }

  async function importCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file || demo) return;
    const csvText = await file.text();
    setBusy(true);
    try {
      const res = await fetch("/api/crm/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import_csv", csvText }),
      });
      const json = (await res.json().catch(() => null)) as { imported?: number; guests?: GuestProfile[]; error?: string } | null;
      if (!res.ok) return notify(json?.error || t("CSV import failed.", "Impor CSV gagal."));
      if (json?.guests) setGuests(json.guests);
      notify(t(`Imported ${json?.imported ?? 0} guests from CSV.`, `${json?.imported ?? 0} tamu berhasil diimpor dari CSV.`));
    } finally {
      setBusy(false);
    }
  }

  async function changeSegment(id: string, segment: GuestSegment) {
    if (demo) return;
    const res = await fetch("/api/crm/guests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, segment }),
    });
    if (res.ok) {
      setGuests((prev) => prev.map((g) => (g.id === id ? { ...g, segment } : g)));
      notify(t("Guest segment updated.", "Segmen tamu diperbarui."));
    }
  }

  async function removeGuest(id: string) {
    if (demo) return;
    const res = await fetch(`/api/crm/guests?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setGuests((prev) => prev.filter((g) => g.id !== id));
      notify(t("Guest removed.", "Profil tamu dihapus."));
    }
  }

  const filtered = useMemo(
    () => (segmentFilter === "all" ? guests : guests.filter((g) => g.segment === segmentFilter)),
    [guests, segmentFilter]
  );

  const vipCount = guests.filter((g) => g.segment === "vip").length;
  const repeatCount = guests.filter((g) => g.segment === "repeat_guest" || g.totalStays >= 2).length;
  const totalSpend = guests.reduce((sum, g) => sum + g.totalSpendIdr, 0);

  return (
    <>
      <dl className="kpi-grid">
        <Kpi title={t("Total guest profiles", "Total profil tamu")} value={String(guests.length)} change={undefined} />
        <Kpi title="VIP Guests" value={String(vipCount)} change={undefined} />
        <Kpi title="Repeat Guests" value={String(repeatCount)} change={undefined} />
        <Kpi title={t("Tracked direct spend", "Total transaksi langsung")} value={formatIdr(totalSpend)} change={undefined} />
      </dl>

      <div className="subtab-bar">
        <div className="segmented" role="tablist" aria-label={t("Filter by segment", "Filter segmen tamu")}>
          <button type="button" role="tab" aria-selected={segmentFilter === "all"} onClick={() => setSegmentFilter("all")}>
            <Users size={13} aria-hidden="true" /> {t("All", "Semua")} ({guests.length})
          </button>
          {GUEST_SEGMENTS.map((seg) => (
            <button key={seg} type="button" role="tab" aria-selected={segmentFilter === seg} onClick={() => setSegmentFilter(seg)}>
              {locale === "id" ? SEGMENT_LABELS[seg].id : SEGMENT_LABELS[seg].en}
            </button>
          ))}
        </div>

        <div className="heading-actions">
          <button type="button" className="button button-primary" disabled={busy} onClick={syncFromPlatform}>
            <RefreshCw size={14} aria-hidden="true" /> {t("Sync Bookings & Concierge", "Sync Booking & Concierge")}
          </button>
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => csvRef.current?.click()}>
            <Upload size={14} aria-hidden="true" /> {t("Import CSV", "Impor CSV")}
          </button>
          <input ref={csvRef} type="file" accept=".csv,text/csv" hidden onChange={importCsv} />
        </div>
      </div>

      <div className="two-columns">
        <section className="panel">
          <PanelHeading
            title={t("Add guest profile", "Tambah profil tamu")}
            note={t("Manually add VIP, corporate, or past guests to your Neon CRM.", "Tambahkan tamu VIP, corporate, atau tamu lama ke Neon CRM.")}
          />
          <form className="modal-form" onSubmit={addGuest}>
            <label className="field"><span>{t("Full name", "Nama lengkap")}</span><input name="fullName" placeholder="Budi Santoso" required /></label>
            <div className="two-columns">
              <label className="field"><span>WhatsApp</span><input name="whatsapp" placeholder="081234567890" /></label>
              <label className="field"><span>Email</span><input type="email" name="email" placeholder="budi@email.com" /></label>
            </div>
            <label className="field">
              <span>{t("Guest segment", "Segmen tamu")}</span>
              <select name="segment" defaultValue="leisure">
                {GUEST_SEGMENTS.map((seg) => (
                  <option key={seg} value={seg}>
                    {locale === "id" ? SEGMENT_LABELS[seg].id : SEGMENT_LABELS[seg].en}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("Preferences / Notes", "Preferensi / Catatan")}</span>
              <input name="preferences" placeholder={t("e.g. Ocean view, extra bed, vegetarian breakfast", "mis. Ocean view, extra bed, corporate gathering")} />
            </label>
            <button type="submit" className="button button-primary" disabled={busy}>
              <Plus size={15} aria-hidden="true" /> {t("Save guest", "Simpan tamu")}
            </button>
          </form>
        </section>

        <section className="panel">
          <PanelHeading
            title={t("Guest Directory", "Direktori Tamu Terpusat")}
            note={t("Unified profiles from Direct Booking, Concierge AI, and CSV imports.", "Profil gabungan dari Direct Booking, Concierge AI, dan impor CSV.")}
          />
          {filtered.length === 0 ? (
            <EmptyState
              title={t("No guest profiles yet", "Belum ada profil tamu")}
              text={t("Click 'Sync Bookings & Concierge' or import a CSV to populate your Guest CRM.", "Klik 'Sync Booking & Concierge' atau impor CSV untuk mengisi Guest CRM.")}
            />
          ) : (
            <div className="list">
              {filtered.map((g) => (
                <div className="list-row" key={g.id}>
                  <div className="list-main">
                    <strong>
                      {g.fullName} <span className="tag">{g.source}</span>
                    </strong>
                    <span>
                      {g.whatsapp && <code>{g.whatsapp}</code>}
                      {g.email && <> · {g.email}</>}
                      {g.totalStays > 0 && <> · {g.totalStays} {t("stays", "stay")} ({formatIdr(g.totalSpendIdr)})</>}
                      {g.preferences && <> · {g.preferences}</>}
                    </span>
                  </div>
                  <select
                    className="status-select"
                    value={g.segment}
                    onChange={(e) => changeSegment(g.id, e.target.value as GuestSegment)}
                    aria-label={`${t("Segment", "Segmen")} ${g.fullName}`}
                  >
                    {GUEST_SEGMENTS.map((seg) => (
                      <option key={seg} value={seg}>
                        {locale === "id" ? SEGMENT_LABELS[seg].id : SEGMENT_LABELS[seg].en}
                      </option>
                    ))}
                  </select>
                  {g.whatsapp && (
                    <a
                      className="button button-secondary button-compact"
                      href={buildWhatsAppHandoffUrl(
                        g.whatsapp,
                        `Halo ${g.fullName}, salam hangat dari ${site.name}! Kami punya penawaran khusus booking langsung untuk kunjungan Anda berikutnya.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WA <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  )}
                  <button type="button" className="icon-button row-delete" onClick={() => removeGuest(g.id)} aria-label={`Delete ${g.fullName}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
