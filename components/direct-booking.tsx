"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  BedDouble, CalendarCheck, Copy, CreditCard, ExternalLink, Plus, Sparkles, Trash2
} from "lucide-react";
import { EmptyState, Kpi, PanelHeading } from "@/components/ui";
import {
  BOOKING_STATUSES,
  BOOKING_UNIT_TYPES,
  buildPublicBookingUrl,
  ESTIMATED_OTA_COMMISSION_RATE,
  type BookingStatus,
  type BookingUnit,
  type BookingUnitType,
  type DirectBooking,
} from "@/lib/booking";
import { buildWhatsAppHandoffUrl } from "@/lib/concierge";
import { DEMO_BOOKINGS, DEMO_BOOKING_UNITS, DEMO_ORG_SLUG } from "@/lib/demo-hospitality";
import { formatIdr } from "@/lib/entitlements";
import { useLocale } from "@/lib/i18n";
import type { Site } from "@/lib/workspace";

type SubTab = "units" | "reservations";

const UNIT_TYPE_LABELS: Record<BookingUnitType, { en: string; id: string }> = {
  room: { en: "Room", id: "Kamar" },
  villa: { en: "Villa", id: "Vila" },
  glamping: { en: "Glamping", id: "Glamping" },
  spa: { en: "Spa & Wellness", id: "Spa & Wellness" },
  dining: { en: "Dining / Table", id: "Restoran / Meja" },
  mice: { en: "MICE / Meeting", id: "MICE / Meeting" },
  wedding: { en: "Wedding Venue", id: "Paket Wedding" },
  package: { en: "Stay Package", id: "Paket Menginap" },
};

const SAMPLE_UNITS: {
  unitType: BookingUnitType;
  name: string;
  description: string;
  priceIdr: number;
  capacity: number;
  totalInventory: number;
}[] = [
  {
    unitType: "room",
    name: "Ocean View Deluxe Room",
    description: "Kamar menghadap pantai, king bed, sarapan 2 orang, Wi-Fi cepat, dan bonus late check-out khusus booking langsung.",
    priceIdr: 850000,
    capacity: 2,
    totalInventory: 8,
  },
  {
    unitType: "villa",
    name: "Private Pool Family Villa",
    description: "Vila 2 kamar dengan kolam renang pribadi, ruang keluarga, dan sarapan untuk 4 tamu.",
    priceIdr: 1950000,
    capacity: 4,
    totalInventory: 3,
  },
  {
    unitType: "mice",
    name: "Half-Day Corporate Gathering Package",
    description: "Ruang meeting + sound system, 2x coffee break, dan makan siang prasmanan (minimal 20 pax).",
    priceIdr: 4500000,
    capacity: 30,
    totalInventory: 2,
  },
];

export function DirectBookingPanel({
  site,
  demo,
  notify,
}: {
  site: Site;
  demo: boolean;
  notify: (message: string) => void;
}) {
  const { locale, t } = useLocale();
  const [subTab, setSubTab] = useState<SubTab>("units");
  const [orgSlug, setOrgSlug] = useState(DEMO_ORG_SLUG);
  const [units, setUnits] = useState<BookingUnit[]>(() => (demo ? DEMO_BOOKING_UNITS : []));
  const [bookings, setBookings] = useState<DirectBooking[]>(() => (demo ? DEMO_BOOKINGS : []));
  const [usingDummy, setUsingDummy] = useState(demo);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo) return;
    Promise.all([
      fetch("/api/booking/units", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/booking/reservations", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([uData, bData]) => {
        if (uData && !uData.neonConnected) {
          setUsingDummy(true);
          setUnits(DEMO_BOOKING_UNITS);
          setBookings(DEMO_BOOKINGS);
          setOrgSlug(DEMO_ORG_SLUG);
          return;
        }
        if (uData?.units) setUnits(uData.units);
        if (uData?.orgSlug) setOrgSlug(uData.orgSlug);
        if (bData?.bookings) setBookings(bData.bookings);
      })
      .catch(() => {});
  }, [demo]);

  async function addUnit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const body = {
      unitType: String(fd.get("unitType") ?? "room") as BookingUnitType,
      name: String(fd.get("name") ?? "").trim(),
      description: String(fd.get("description") ?? "").trim(),
      priceIdr: Number(fd.get("priceIdr")),
      capacity: Number(fd.get("capacity") || 2),
      totalInventory: Number(fd.get("totalInventory") || 1),
    };
    if (!body.name || !body.priceIdr) return;
    if (usingDummy) {
      setUnits((prev) => [{ id: `demo-unit-${Date.now()}`, organizationId: "demo-org", ...body, isActive: true }, ...prev]);
      form.reset();
      notify(t("Added to demo catalog (not persisted).", "Ditambahkan ke katalog demo (sementara)."));
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/booking/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as { unit?: BookingUnit; error?: string } | null;
      if (!res.ok || !json?.unit) {
        notify(json?.error || t("Could not save unit.", "Gagal menyimpan unit."));
        return;
      }
      setUnits((prev) => [json.unit!, ...prev]);
      form.reset();
      notify(t("Booking unit saved to Neon.", "Unit booking tersimpan ke Neon."));
    } finally {
      setBusy(false);
    }
  }

  async function seedUnits() {
    if (demo) return;
    setBusy(true);
    try {
      const created: BookingUnit[] = [];
      for (const sample of SAMPLE_UNITS) {
        const res = await fetch("/api/booking/units", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sample),
        });
        const json = (await res.json().catch(() => null)) as { unit?: BookingUnit } | null;
        if (res.ok && json?.unit) created.push(json.unit);
      }
      if (created.length) {
        setUnits((prev) => [...created.reverse(), ...prev]);
        notify(t(`Added ${created.length} sample hospitality units.`, `${created.length} contoh unit hospitality ditambahkan.`));
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeUnit(id: string) {
    if (demo) return;
    const res = await fetch(`/api/booking/units?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setUnits((prev) => prev.filter((u) => u.id !== id));
      notify(t("Unit removed.", "Unit dihapus."));
    } else {
      notify(t("Cannot delete unit with existing bookings.", "Unit yang sudah punya reservasi tidak bisa dihapus."));
    }
  }

  async function changeStatus(id: string, status: BookingStatus) {
    if (demo) return;
    const res = await fetch("/api/booking/reservations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
      notify(t("Reservation status updated.", "Status reservasi diperbarui."));
    }
  }

  const publicUrl = buildPublicBookingUrl(
    typeof window !== "undefined" ? window.location.origin : "https://hone-seo-dashboard.vercel.app",
    orgSlug
  );

  async function copyBookingUrl() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      notify(t("Public direct booking URL copied.", "Link halaman direct booking disalin."));
    } catch {
      notify(publicUrl);
    }
  }

  const activeBookings = bookings.filter((b) => b.status !== "cancelled");
  const grossRevenue = activeBookings.reduce((sum, b) => sum + b.totalAmountIdr, 0);
  const otaSaved = Math.round(grossRevenue * ESTIMATED_OTA_COMMISSION_RATE);

  return (
    <>
      <dl className="kpi-grid">
        <Kpi title={t("Active units & packages", "Unit & paket aktif")} value={String(units.length)} change={undefined} />
        <Kpi title={t("Direct bookings", "Total direct booking")} value={String(activeBookings.length)} change={undefined} />
        <Kpi title={t("Direct gross value", "Nilai transaksi langsung")} value={formatIdr(grossRevenue)} change={undefined} />
        <Kpi title={t("Est. OTA commission saved (18%)", "Hemat komisi OTA (~18%)")} value={formatIdr(otaSaved)} change={undefined} />
      </dl>

      <div className="subtab-bar">
        <div className="segmented" role="tablist" aria-label={t("Direct Booking sections", "Bagian Direct Booking")}>
          <button type="button" role="tab" aria-selected={subTab === "units"} onClick={() => setSubTab("units")}>
            <BedDouble size={14} aria-hidden="true" /> {t("Units & Packages", "Katalog Unit & Paket")} ({units.length})
          </button>
          <button type="button" role="tab" aria-selected={subTab === "reservations"} onClick={() => setSubTab("reservations")}>
            <CalendarCheck size={14} aria-hidden="true" /> {t("Reservations", "Reservasi Masuk")} ({bookings.length})
          </button>
        </div>

        <div className="heading-actions">
          <button type="button" className="button button-secondary" onClick={copyBookingUrl}>
            <Copy size={14} aria-hidden="true" /> {t("Copy booking link", "Salin link booking")}
          </button>
          <a className="button button-primary" href={`/book/${orgSlug}`} target="_blank" rel="noreferrer">
            {t("Open guest booking page", "Buka halaman tamu")} <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </div>

      {subTab === "units" && (
        <div className="two-columns">
          <section className="panel">
            <PanelHeading
              title={t("Add room, villa, or package", "Tambah kamar, vila, atau paket")}
              note={t("Published automatically to your public direct booking page (/book/[orgSlug]) & Concierge AI.", "Otomatis tampil di halaman booking publik (/book/[orgSlug]) & dibagikan oleh Concierge AI.")}
            />
            <form className="modal-form" onSubmit={addUnit}>
              <label className="field">
                <span>{t("Unit / Service type", "Tipe unit / layanan")}</span>
                <select name="unitType" defaultValue="room">
                  {BOOKING_UNIT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {locale === "id" ? UNIT_TYPE_LABELS[type].id : UNIT_TYPE_LABELS[type].en}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t("Name", "Nama unit / paket")}</span>
                <input name="name" placeholder="Ocean View Deluxe Room" required />
              </label>
              <label className="field">
                <span>{t("Description & inclusions", "Deskripsi & fasilitas termasuk")}</span>
                <textarea name="description" rows={3} placeholder={t("King bed, breakfast for 2, free Wi-Fi, best-rate direct perk.", "King bed, sarapan 2 orang, Wi-Fi gratis, bonus direct booking.")} />
              </label>
              <div className="two-columns">
                <label className="field">
                  <span>{t("Rate per night / pkg (IDR)", "Harga per malam / paket (IDR)")}</span>
                  <input type="number" name="priceIdr" min={10000} step={10000} defaultValue={850000} required />
                </label>
                <label className="field">
                  <span>{t("Guest capacity", "Kapasitas tamu")}</span>
                  <input type="number" name="capacity" min={1} defaultValue={2} required />
                </label>
              </div>
              <label className="field">
                <span>{t("Total available inventory (units)", "Jumlah unit tersedia")}</span>
                <input type="number" name="totalInventory" min={1} defaultValue={5} required />
              </label>
              <button type="submit" className="button button-primary" disabled={busy}>
                <Plus size={15} aria-hidden="true" /> {t("Save unit", "Simpan unit")}
              </button>
            </form>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>{t("Direct Booking Catalog", "Katalog Direct Booking")}</h2>
                <p>{t("Guests can book direct & pay full or 30% DP via DOKU.", "Tamu bisa pesan langsung & bayar lunas atau DP 30% via DOKU.")}</p>
              </div>
              {units.length === 0 && !demo && (
                <button type="button" className="button button-secondary" disabled={busy} onClick={seedUnits}>
                  <Sparkles size={14} aria-hidden="true" /> {t("Load 3 samples", "Muat 3 contoh")}
                </button>
              )}
            </div>
            {units.length === 0 ? (
              <EmptyState
                title={t("No booking units yet", "Belum ada katalog unit")}
                text={t("Add rooms, villas, spa, or MICE packages so guests can book directly without OTA fees.", "Tambahkan kamar, vila, spa, atau paket MICE agar tamu bisa booking langsung tanpa komisi OTA.")}
              />
            ) : (
              <div className="list">
                {units.map((u) => (
                  <div className="list-row" key={u.id}>
                    <div className="list-main">
                      <strong>
                        {u.name} <span className="tag">{locale === "id" ? UNIT_TYPE_LABELS[u.unitType].id : UNIT_TYPE_LABELS[u.unitType].en}</span>
                      </strong>
                      <span>
                        <strong>{formatIdr(u.priceIdr)}</strong> · {u.capacity} {t("guests", "tamu")} · {u.totalInventory} {t("units", "unit")}
                        {u.description && <> · {u.description}</>}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-button row-delete"
                      onClick={() => removeUnit(u.id)}
                      aria-label={`${t("Delete", "Hapus")} ${u.name}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "reservations" && (
        <section className="panel">
          <PanelHeading
            title={t("Direct Reservations & DOKU Payments", "Daftar Reservasi Langsung & Pembayaran DOKU")}
            note={t("Paid DOKU invoices (HONE-BK-*) automatically confirm reservations via webhook.", "Invoice DOKU (HONE-BK-*) yang lunas otomatis mengubah status jadi CONFIRMED lewat webhook.")}
          />
          {bookings.length === 0 ? (
            <EmptyState
              title={t("No direct bookings yet", "Belum ada reservasi masuk")}
              text={t("Share your public booking link (/book/[orgSlug]) or let Concierge AI send it automatically to guests.", "Bagikan link halaman booking publik (/book/[orgSlug]) atau biarkan Concierge AI mengirimkannya otomatis.")}
            />
          ) : (
            <div className="list">
              {bookings.map((b) => (
                <div className="list-row" key={b.id}>
                  <div className="list-main">
                    <strong>
                      <code>{b.bookingCode}</code> · {b.guestName} ({b.unitName})
                    </strong>
                    <span>
                      {b.checkInDate} → {b.checkOutDate} ({b.nights} {t("nights", "malam")}) · {b.guestsCount} {t("guests", "tamu")} ·{" "}
                      <strong>{formatIdr(b.payableAmountIdr)}</strong> ({b.paymentOption === "dp_30" ? "DP 30%" : t("Full", "Lunas")})
                    </span>
                  </div>
                  <select
                    className="status-select"
                    value={b.status}
                    onChange={(e) => changeStatus(b.id, e.target.value as BookingStatus)}
                    aria-label={`${t("Status", "Status")} ${b.bookingCode}`}
                  >
                    {BOOKING_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  {b.dokuPaymentUrl && b.status === "pending" && (
                    <a className="button button-secondary button-compact" href={b.dokuPaymentUrl} target="_blank" rel="noreferrer">
                      <CreditCard size={13} aria-hidden="true" /> DOKU
                    </a>
                  )}
                  <a
                    className="button button-secondary button-compact"
                    href={buildWhatsAppHandoffUrl(
                      b.guestWhatsapp,
                      `Halo ${b.guestName}, reservasi langsung Anda (${b.bookingCode}) di ${site.name} untuk ${b.unitName} tanggal ${b.checkInDate} s/d ${b.checkOutDate} sudah kami terima.${b.dokuPaymentUrl ? ` Link pembayaran DOKU: ${b.dokuPaymentUrl}` : ""}`
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp <ExternalLink size={13} aria-hidden="true" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
