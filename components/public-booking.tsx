"use client";

import { useMemo, useState, type FormEvent } from "react";
import { BedDouble, CheckCircle2, CreditCard, ExternalLink, ShieldCheck } from "lucide-react";
import { BrandLockup } from "@/components/brand";
import {
  calculateBookingTotals,
  calculateNights,
  type BookingPaymentOption,
  type BookingUnit,
  type DirectBooking,
} from "@/lib/booking";
import { formatIdr } from "@/lib/entitlements";

function todayIso(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function PublicBookingView({
  orgSlug,
  orgName,
  units,
}: {
  orgSlug: string;
  orgName: string;
  units: BookingUnit[];
}) {
  const [selectedUnitId, setSelectedUnitId] = useState(units[0]?.id ?? "");
  const [checkInDate, setCheckInDate] = useState(() => todayIso(1));
  const [checkOutDate, setCheckOutDate] = useState(() => todayIso(2));
  const [guestsCount, setGuestsCount] = useState(2);
  const [paymentOption, setPaymentOption] = useState<BookingPaymentOption>("full");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestWhatsapp, setGuestWhatsapp] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<DirectBooking | null>(null);

  const selectedUnit = useMemo(() => units.find((u) => u.id === selectedUnitId) ?? units[0], [units, selectedUnitId]);
  const nights = useMemo(() => calculateNights(checkInDate, checkOutDate), [checkInDate, checkOutDate]);
  const totals = useMemo(
    () =>
      selectedUnit
        ? calculateBookingTotals({ unitPriceIdr: selectedUnit.priceIdr, nights, paymentOption })
        : { totalAmountIdr: 0, payableAmountIdr: 0, estimatedOtaSavedIdr: 0 },
    [selectedUnit, nights, paymentOption]
  );

  async function submitBooking(e: FormEvent) {
    e.preventDefault();
    if (!selectedUnit) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/booking/public/${encodeURIComponent(orgSlug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: selectedUnit.id,
          guestName,
          guestEmail,
          guestWhatsapp,
          checkInDate,
          checkOutDate,
          guestsCount,
          paymentOption,
          notes,
        }),
      });
      const json = (await res.json().catch(() => null)) as { booking?: DirectBooking; error?: string } | null;
      if (!res.ok || !json?.booking) {
        setError(json?.error || "Gagal memproses reservasi.");
        return;
      }
      setCreated(json.booking);
    } catch {
      setError("Gagal menghubungi server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", paddingBottom: "48px" }}>
      <header style={{ background: "var(--navy)", color: "#fff", padding: "18px 24px" }}>
        <div style={{ maxWidth: "960px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
          <div>
            <BrandLockup />
            <div style={{ fontSize: "13px", color: "var(--navy-text)", marginTop: "4px" }}>
              Direct Booking Resmi · {orgName}
            </div>
          </div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#bfe8d7" }}>
            <ShieldCheck size={15} aria-hidden="true" /> Jaminan Harga Terbaik (Tanpa Biaya OTA)
          </span>
        </div>
      </header>

      <main style={{ maxWidth: "960px", margin: "28px auto 0", padding: "0 20px" }}>
        {units.length === 0 ? (
          <section className="panel">
            <h2>Katalog Direct Booking belum tersedia</h2>
            <p className="quiet" style={{ marginTop: "6px" }}>
              Properti {orgName} belum menambahkan kamar atau paket di katalog H One Direct Booking.
            </p>
          </section>
        ) : created ? (
          <section className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--green)" }}>
              <CheckCircle2 size={24} aria-hidden="true" />
              <h1 style={{ fontSize: "22px" }}>Reservasi Langsung Berhasil Dibuat!</h1>
            </div>
            <p style={{ marginTop: "10px", color: "var(--muted)" }}>
              Kode Booking: <strong><code>{created.bookingCode}</code></strong> · {created.unitName} ({created.checkInDate} s/d {created.checkOutDate}, {created.nights} malam)
            </p>
            <p style={{ marginTop: "6px", fontSize: "18px", fontWeight: 700 }}>
              Total Bayar Sekarang ({created.paymentOption === "dp_30" ? "DP 30%" : "Lunas"}): {formatIdr(created.payableAmountIdr)}
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px" }}>
              {created.dokuPaymentUrl && (
                <a className="button button-primary" href={created.dokuPaymentUrl} target="_blank" rel="noreferrer">
                  <CreditCard size={16} aria-hidden="true" /> Bayar Sekarang via DOKU <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
              <button type="button" className="button button-secondary" onClick={() => setCreated(null)}>
                Buat Reservasi Lain
              </button>
            </div>
          </section>
        ) : (
          <div className="two-columns">
            <section className="panel">
              <h2>1. Pilih Kamar / Vila / Paket</h2>
              <div className="list" style={{ marginTop: "12px" }}>
                {units.map((u) => {
                  const active = selectedUnit?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedUnitId(u.id)}
                      style={{
                        textAlign: "left",
                        padding: "14px",
                        borderRadius: "10px",
                        border: active ? "2px solid var(--blue)" : "1px solid var(--line)",
                        background: active ? "var(--blue-soft)" : "var(--surface)",
                        marginBottom: "10px",
                        width: "100%",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "center" }}>
                        <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <BedDouble size={15} aria-hidden="true" /> {u.name}
                        </strong>
                        <strong>{formatIdr(u.priceIdr)}</strong>
                      </div>
                      <p style={{ fontSize: "13px", color: "var(--muted)", marginTop: "4px" }}>
                        Kapasitas {u.capacity} tamu · {u.description || "Harga spesial booking langsung."}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="panel">
              <h2>2. Detail Menginap &amp; Pembayaran DOKU</h2>
              <form className="modal-form" style={{ marginTop: "12px" }} onSubmit={submitBooking}>
                <div className="two-columns">
                  <label className="field">
                    <span>Check-in</span>
                    <input type="date" value={checkInDate} onChange={(e) => setCheckInDate(e.target.value)} required />
                  </label>
                  <label className="field">
                    <span>Check-out</span>
                    <input type="date" value={checkOutDate} min={checkInDate} onChange={(e) => setCheckOutDate(e.target.value)} required />
                  </label>
                </div>
                <div className="two-columns">
                  <label className="field">
                    <span>Jumlah tamu</span>
                    <input type="number" min={1} max={50} value={guestsCount} onChange={(e) => setGuestsCount(Number(e.target.value))} required />
                  </label>
                  <label className="field">
                    <span>Opsi pembayaran</span>
                    <select value={paymentOption} onChange={(e) => setPaymentOption(e.target.value as BookingPaymentOption)}>
                      <option value="full">Bayar Lunas ({formatIdr(totals.totalAmountIdr)})</option>
                      <option value="dp_30">DP 30% ({formatIdr(Math.round(totals.totalAmountIdr * 0.3))})</option>
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>Nama lengkap tamu</span>
                  <input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Budi Santoso" required />
                </label>
                <div className="two-columns">
                  <label className="field">
                    <span>Email (untuk bukti booking)</span>
                    <input type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="budi@email.com" required />
                  </label>
                  <label className="field">
                    <span>Nomor WhatsApp</span>
                    <input value={guestWhatsapp} onChange={(e) => setGuestWhatsapp(e.target.value)} placeholder="081234567890" required />
                  </label>
                </div>
                <label className="field">
                  <span>Catatan khusus (opsional)</span>
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Extra bed / honeymoon setup / late check-in" />
                </label>

                <div style={{ padding: "12px", borderRadius: "8px", background: "var(--bg)", border: "1px solid var(--line)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "14px" }}>
                    <span>{selectedUnit?.name} × {nights} malam</span>
                    <strong>{formatIdr(totals.totalAmountIdr)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "16px", marginTop: "6px", color: "var(--blue-dark)" }}>
                    <strong>Bayar Sekarang ({paymentOption === "dp_30" ? "DP 30%" : "Lunas"})</strong>
                    <strong>{formatIdr(totals.payableAmountIdr)}</strong>
                  </div>
                </div>

                {error && <p style={{ color: "var(--red)", fontSize: "14px" }}>{error}</p>}

                <button type="submit" className="button button-primary" disabled={busy}>
                  <CreditCard size={16} aria-hidden="true" /> {busy ? "Membuat Link DOKU..." : "Konfirmasi & Lanjut ke DOKU"}
                </button>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
