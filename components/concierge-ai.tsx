"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle, BookOpen, Bot, Copy, ExternalLink, Inbox, MessageSquare, Plus, Send, Sparkles, Trash2
} from "lucide-react";
import { EmptyState, Kpi, PanelHeading } from "@/components/ui";
import {
  buildWhatsAppHandoffUrl,
  buildWidgetEmbedCode,
  composeConciergeReply,
  KB_CATEGORIES,
  LEAD_STATUSES,
  type ConciergeLead,
  type KbCategory,
  type KbItem,
  type LeadStatus,
} from "@/lib/concierge";
import { DEMO_CONCIERGE_LEADS, DEMO_KB_ITEMS, DEMO_ORG_SLUG } from "@/lib/demo-hospitality";
import { useLocale } from "@/lib/i18n";
import type { Site } from "@/lib/workspace";

type SubTab = "kb" | "simulator" | "leads";

type ChatTurn = {
  id: string;
  role: "guest" | "concierge";
  text: string;
  matchedTitles?: string[];
  needsHandoff?: boolean;
};

const CATEGORY_LABELS: Record<KbCategory, { en: string; id: string }> = {
  rates: { en: "Rates & Rooms", id: "Harga & Kamar" },
  faq: { en: "FAQ", id: "FAQ" },
  facilities: { en: "Facilities", id: "Fasilitas" },
  promo: { en: "Promo & Packages", id: "Promo & Paket" },
  sop: { en: "Check-in & Policy", id: "SOP & Kebijakan" },
  location: { en: "Location & Route", id: "Lokasi & Rute" },
};

const SAMPLE_KB_SEEDS: { category: KbCategory; title: string; content: string }[] = [
  {
    category: "rates",
    title: "Harga Kamar & Vila Direct Booking",
    content: "Deluxe Room mulai Rp 750.000/malam, Private Pool Villa mulai Rp 1.650.000/malam. Booking langsung lewat website/WA gratis sarapan untuk 2 orang & jaminan harga terbaik tanpa biaya OTA.",
  },
  {
    category: "sop",
    title: "Jam Check-in, Check-out & Kebijakan Anak",
    content: "Check-in mulai pukul 14.00 WIB, check-out maksimal pukul 12.00 WIB. Early check-in tersedia sesuai ketersediaan kamar. Anak usia di bawah 6 tahun menginap gratis dengan tempat tidur orang tua.",
  },
  {
    category: "facilities",
    title: "Fasilitas Utama, Restoran & Parkir",
    content: "Tersedia kolam renang, restoran dengan menu lokal & seafood, Wi-Fi kencang di semua area, area ramah keluarga, serta parkir mobil & bus wisata gratis.",
  },
];

export function ConciergeAiPanel({
  site,
  demo,
  notify,
}: {
  site: Site;
  demo: boolean;
  notify: (message: string) => void;
}) {
  const { locale, t } = useLocale();
  const [subTab, setSubTab] = useState<SubTab>("kb");
  const [orgSlug, setOrgSlug] = useState(DEMO_ORG_SLUG);
  const [kbItems, setKbItems] = useState<KbItem[]>(() => (demo ? DEMO_KB_ITEMS : []));
  const [leads, setLeads] = useState<ConciergeLead[]>(() => (demo ? DEMO_CONCIERGE_LEADS : []));
  const [usingDummy, setUsingDummy] = useState(demo);
  const [busy, setBusy] = useState(false);

  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<ChatTurn[]>([
    {
      id: "welcome",
      role: "concierge",
      text:
        locale === "id"
          ? `Halo! Saya H One Concierge AI untuk ${site.name}. Coba tanyakan harga kamar, jam check-in, fasilitas, atau sertakan nomor WA untuk tes auto-capture lead.`
          : `Hello! I am H One Concierge AI for ${site.name}. Ask about room rates, check-in policy, facilities, or include a WhatsApp number to test automatic lead capture.`,
    },
  ]);

  useEffect(() => {
    if (demo) return;
    Promise.all([
      fetch("/api/concierge/kb", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/concierge/leads", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([kbData, leadData]) => {
        if (kbData && !kbData.neonConnected) {
          setUsingDummy(true);
          setKbItems(DEMO_KB_ITEMS);
          setLeads(DEMO_CONCIERGE_LEADS);
          setOrgSlug(DEMO_ORG_SLUG);
          return;
        }
        if (kbData?.items) setKbItems(kbData.items);
        if (kbData?.orgSlug) setOrgSlug(kbData.orgSlug);
        if (leadData?.leads) setLeads(leadData.leads);
      })
      .catch(() => {});
  }, [demo]);

  async function addKb(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const category = String(fd.get("category") ?? "faq") as KbCategory;
    const title = String(fd.get("title") ?? "").trim();
    const content = String(fd.get("content") ?? "").trim();
    if (!title || !content) return;
    if (usingDummy) {
      setKbItems((prev) => [{ id: `demo-kb-${Date.now()}`, organizationId: "demo-org", category, title, content, isActive: true }, ...prev]);
      form.reset();
      notify(t("Added to demo Knowledge Base (not persisted).", "Ditambahkan ke Knowledge Base demo (sementara)."));
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/concierge/kb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, title, content }),
      });
      const json = (await res.json().catch(() => null)) as { item?: KbItem; error?: string } | null;
      if (!res.ok || !json?.item) {
        notify(json?.error || t("Failed to save KB item.", "Gagal menyimpan item KB."));
        return;
      }
      setKbItems((prev) => [json.item!, ...prev]);
      form.reset();
      notify(t("Knowledge Base entry saved to Neon.", "Knowledge Base tersimpan ke Neon."));
    } finally {
      setBusy(false);
    }
  }

  async function seedSampleKb() {
    if (demo) return notify(t("Disabled in demo mode.", "Nonaktif di mode demo."));
    setBusy(true);
    try {
      const created: KbItem[] = [];
      for (const sample of SAMPLE_KB_SEEDS) {
        const res = await fetch("/api/concierge/kb", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sample),
        });
        const json = (await res.json().catch(() => null)) as { item?: KbItem } | null;
        if (res.ok && json?.item) created.push(json.item);
      }
      if (created.length) {
        setKbItems((prev) => [...created.reverse(), ...prev]);
        notify(t(`Added ${created.length} sample hospitality KB entries.`, `${created.length} contoh Knowledge Base hospitality ditambahkan.`));
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeKb(id: string) {
    if (demo) return;
    const res = await fetch(`/api/concierge/kb?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setKbItems((prev) => prev.filter((item) => item.id !== id));
      notify(t("KB entry removed.", "Item KB dihapus."));
    }
  }

  async function sendTestMessage(e: FormEvent) {
    e.preventDefault();
    const message = chatInput.trim();
    if (!message) return;
    setChatInput("");
    const guestTurn: ChatTurn = { id: `g-${Date.now()}`, role: "guest", text: message };
    setChatLog((prev) => [...prev, guestTurn]);
    if (usingDummy) {
      const localRes = composeConciergeReply({
        message,
        propertyName: site.name,
        directBookingUrl: `${typeof window !== "undefined" ? window.location.origin : ""}/book/${orgSlug}`,
        kbItems,
      });
      setChatLog((prev) => [
        ...prev,
        {
          id: `c-${Date.now()}`,
          role: "concierge",
          text: localRes.reply,
          matchedTitles: localRes.matchedTitles,
          needsHandoff: localRes.signals.needsHandoff,
        },
      ]);
      if (localRes.signals.contact) {
        setLeads((prev) => [
          {
            id: `demo-lead-${Date.now()}`,
            organizationId: "demo-org",
            guestName: "Tamu Demo",
            guestContact: localRes.signals.contact!,
            checkInDate: localRes.signals.dateHint,
            guestsCount: localRes.signals.guestsCount,
            inquirySummary: message,
            channel: "simulator",
            status: "new",
            needsHandoff: localRes.signals.needsHandoff,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        notify(t("Demo guest lead captured to Lead Inbox!", "Lead tamu demo masuk ke Lead Inbox!"));
      }
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/concierge/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          propertyName: site.name,
          directBookingUrl: `https://${site.domain}`,
          autoCaptureLead: !demo,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        reply?: string;
        matchedTitles?: string[];
        signals?: { needsHandoff?: boolean };
        capturedLead?: ConciergeLead | null;
        error?: string;
      } | null;

      if (!res.ok || !json?.reply) {
        notify(json?.error || t("Concierge request failed.", "Permintaan Concierge gagal."));
        return;
      }

      setChatLog((prev) => [
        ...prev,
        {
          id: `c-${Date.now()}`,
          role: "concierge",
          text: json.reply!,
          matchedTitles: json.matchedTitles,
          needsHandoff: json.signals?.needsHandoff,
        },
      ]);

      if (json.capturedLead) {
        setLeads((prev) => [json.capturedLead!, ...prev]);
        notify(t("New guest lead auto-captured to Lead Inbox!", "Lead calon tamu otomatis masuk ke Lead Inbox!"));
      }
    } finally {
      setBusy(false);
    }
  }

  async function changeLeadStatus(id: string, status: LeadStatus) {
    if (demo) return;
    const res = await fetch("/api/concierge/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
      notify(t("Lead status updated.", "Status lead diperbarui."));
    }
  }

  const embedCode = buildWidgetEmbedCode(
    typeof window !== "undefined" ? window.location.origin : "https://hone-seo-dashboard.vercel.app",
    orgSlug
  );

  async function copyEmbed() {
    try {
      await navigator.clipboard.writeText(embedCode);
      notify(t("Widget embed code copied.", "Kode embed widget disalin."));
    } catch {
      notify(t("Copy manually from the code box.", "Salin manual dari kotak kode."));
    }
  }

  const handoffCount = leads.filter((l) => l.needsHandoff && l.status === "new").length;
  const bookedCount = leads.filter((l) => l.status === "booked").length;

  return (
    <>
      <dl className="kpi-grid">
        <Kpi title={t("KB entries (Neon)", "Item Knowledge Base")} value={String(kbItems.length)} change={undefined} />
        <Kpi title={t("Captured leads", "Total lead masuk")} value={String(leads.length)} change={undefined} />
        <Kpi title={t("Needs staff handoff", "Perlu handoff staf")} value={String(handoffCount)} change={undefined} />
        <Kpi title={t("Converted to booked", "Jadi booking")} value={String(bookedCount)} change={undefined} />
      </dl>

      <div className="subtab-bar">
        <div className="segmented" role="tablist" aria-label={t("Concierge AI sections", "Bagian Concierge AI")}>
          <button type="button" role="tab" aria-selected={subTab === "kb"} onClick={() => setSubTab("kb")}>
            <BookOpen size={14} aria-hidden="true" /> {t("Knowledge Base", "Knowledge Base")} ({kbItems.length})
          </button>
          <button type="button" role="tab" aria-selected={subTab === "simulator"} onClick={() => setSubTab("simulator")}>
            <MessageSquare size={14} aria-hidden="true" /> {t("Simulator & Embed", "Simulator & Embed")}
          </button>
          <button type="button" role="tab" aria-selected={subTab === "leads"} onClick={() => setSubTab("leads")}>
            <Inbox size={14} aria-hidden="true" /> {t("Lead Inbox", "Inbox Lead")} ({leads.length})
          </button>
        </div>

        {subTab === "kb" && kbItems.length === 0 && !demo && (
          <div className="heading-actions">
            <button type="button" className="button button-secondary" disabled={busy} onClick={seedSampleKb}>
              <Sparkles size={15} aria-hidden="true" /> {t("Load 3 sample hospitality FAQs", "Muat 3 contoh FAQ hospitality")}
            </button>
          </div>
        )}
      </div>

      {subTab === "kb" && (
        <div className="two-columns">
          <section className="panel">
            <PanelHeading
              title={t("Add property knowledge", "Tambah pengetahuan properti")}
              note={t("Concierge AI answers strictly from these verified facts (no hallucinated room rates).", "Concierge AI hanya menjawab dari data terverifikasi ini (tidak mengarang harga kamar).")}
            />
            <form className="modal-form" onSubmit={addKb}>
              <label className="field">
                <span>{t("Category", "Kategori")}</span>
                <select name="category" defaultValue="rates">
                  {KB_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {locale === "id" ? CATEGORY_LABELS[cat].id : CATEGORY_LABELS[cat].en}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t("Topic / Title", "Judul / Topik")}</span>
                <input name="title" placeholder={t("e.g. Private Pool Villa Rates 2027", "mis. Harga Private Pool Villa 2027")} required />
              </label>
              <label className="field">
                <span>{t("Verified answer / details", "Detail & jawaban terverifikasi")}</span>
                <textarea name="content" rows={4} placeholder={t("Include exact rates, inclusions, check-in hours, or direct-booking perks.", "Tulis harga pasti, fasilitas termasuk, jam check-in, atau bonus booking langsung.")} required />
              </label>
              <button type="submit" className="button button-primary" disabled={busy}>
                <Plus size={15} aria-hidden="true" /> {t("Save to Knowledge Base", "Simpan ke Knowledge Base")}
              </button>
            </form>
          </section>

          <section className="panel">
            <PanelHeading
              title={t("Active Knowledge Base", "Knowledge Base Aktif")}
              note={t("Stored in Neon Postgres per organization.", "Tersimpan di Neon Postgres per organisasi.")}
            />
            {kbItems.length === 0 ? (
              <EmptyState
                title={t("Knowledge Base is empty", "Knowledge Base masih kosong")}
                text={t("Add your room rates, check-in policy, and facilities — or load the 3 hospitality samples.", "Tambahkan daftar harga kamar, SOP check-in, dan fasilitas — atau klik muat 3 contoh FAQ.")}
              />
            ) : (
              <div className="list">
                {kbItems.map((item) => (
                  <div className="list-row" key={item.id}>
                    <div className="list-main">
                      <strong>
                        {item.title} <span className="tag">{locale === "id" ? CATEGORY_LABELS[item.category].id : CATEGORY_LABELS[item.category].en}</span>
                      </strong>
                      <span>{item.content}</span>
                    </div>
                    <button
                      type="button"
                      className="icon-button row-delete"
                      onClick={() => removeKb(item.id)}
                      aria-label={`${t("Delete", "Hapus")} ${item.title}`}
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

      {subTab === "simulator" && (
        <div className="two-columns">
          <section className="panel">
            <PanelHeading
              title={t("Live Guest Chat Simulator", "Simulator Chat Tamu 24/7")}
              note={t("Test how Concierge AI answers using your Neon Knowledge Base and captures WhatsApp leads.", "Uji jawaban Concierge AI dari Knowledge Base Neon dan tangkap lead otomatis saat tamu tulis nomor WA.")}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: "380px", overflowY: "auto", padding: "0.5rem 0" }}>
              {chatLog.map((turn) => (
                <div
                  key={turn.id}
                  style={{
                    alignSelf: turn.role === "guest" ? "flex-end" : "flex-start",
                    maxWidth: "88%",
                    padding: "0.75rem 0.95rem",
                    borderRadius: "10px",
                    background: turn.role === "guest" ? "var(--blue)" : "var(--bg)",
                    color: turn.role === "guest" ? "#fff" : "var(--text)",
                    border: turn.role === "guest" ? "none" : "1px solid var(--line)",
                    whiteSpace: "pre-wrap",
                    fontSize: "0.9rem",
                  }}
                >
                  <div>{turn.text}</div>
                  {turn.matchedTitles && turn.matchedTitles.length > 0 && (
                    <div style={{ marginTop: "0.45rem", fontSize: "0.78rem", color: "var(--muted)" }}>
                      <Bot size={12} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "4px" }} />
                      {t("Sources", "Sumber KB")}: {turn.matchedTitles.join(", ")}
                    </div>
                  )}
                  {turn.needsHandoff && (
                    <div style={{ marginTop: "0.35rem", fontSize: "0.78rem", color: "var(--amber)" }}>
                      <AlertTriangle size={12} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "4px" }} />
                      {t("Flagged for receptionist handoff", "Ditandai untuk handoff ke resepsionis")}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={sendTestMessage} style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
              <input
                style={{ flex: 1, padding: "0.55rem 0.75rem", borderRadius: "7px", border: "1px solid var(--control)" }}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={t("e.g. Room rate for 2 guests on 2027-02-14? WA 081234567890", "mis. Harga kamar untuk 2 orang tanggal 2027-02-14? WA 081234567890")}
              />
              <button type="submit" className="button button-primary" disabled={busy}>
                <Send size={15} aria-hidden="true" /> {t("Send", "Kirim")}
              </button>
            </form>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>{t("Website Widget & WhatsApp Handoff", "Widget Website & Handoff WhatsApp")}</h2>
                <p>{t("Embed Concierge AI on your official property website.", "Pasang Concierge AI di website resmi properti Anda.")}</p>
              </div>
              <button type="button" className="button button-primary" onClick={copyEmbed}>
                <Copy size={14} aria-hidden="true" /> {t("Copy Embed", "Salin Embed")}
              </button>
            </div>
            <pre
              style={{
                overflowX: "auto",
                padding: "0.9rem",
                borderRadius: "10px",
                background: "var(--bg)",
                border: "1px solid var(--line)",
                fontSize: "0.8rem",
                lineHeight: 1.5,
              }}
            >
              <code>{embedCode}</code>
            </pre>
            <p className="footnote" style={{ marginTop: "0.75rem" }}>
              {t(
                "Tip: Include a phone/WhatsApp number in the simulator to test automatic lead capture into the Lead Inbox.",
                "Tips: Sertakan nomor WhatsApp di simulator untuk langsung melihat lead calon tamu tercatat otomatis di Inbox Lead."
              )}
            </p>
          </section>
        </div>
      )}

      {subTab === "leads" && (
        <section className="panel">
          <PanelHeading
            title={t("Captured Guest Leads & Receptionist Handover", "Inbox Lead Calon Tamu & Handoff Resepsionis")}
            note={t("Leads captured from Concierge AI chat with 1-click WhatsApp follow-up.", "Lead calon tamu yang ditangkap Concierge AI lengkap dengan tombol follow-up WhatsApp 1-klik.")}
          />
          {leads.length === 0 ? (
            <EmptyState
              title={t("No guest leads yet", "Belum ada lead masuk")}
              text={t("Try sending a message with a WhatsApp number in the Simulator tab to capture your first lead.", "Coba kirim pesan berisi nomor WhatsApp di tab Simulator untuk melihat lead pertama masuk.")}
            />
          ) : (
            <div className="list">
              {leads.map((lead) => (
                <div className="list-row" key={lead.id}>
                  <div className="list-main">
                    <strong>
                      {lead.guestName} · <code>{lead.guestContact}</code>{" "}
                      {lead.needsHandoff && (
                        <span className="tag" style={{ color: "var(--amber)" }}>
                          {t("Handoff", "Perlu Handoff")}
                        </span>
                      )}
                    </strong>
                    <span>
                      {lead.inquirySummary}
                      {lead.checkInDate && <> · {t("Date", "Tanggal")}: <strong>{lead.checkInDate}</strong></>}
                      {lead.guestsCount && <> · {lead.guestsCount} {t("guests", "tamu")}</>}
                    </span>
                  </div>
                  <select
                    className="status-select"
                    value={lead.status}
                    onChange={(e) => changeLeadStatus(lead.id, e.target.value as LeadStatus)}
                    aria-label={`${t("Status", "Status")} ${lead.guestName}`}
                  >
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  {/\d{8,}/.test(lead.guestContact) && (
                    <a
                      className="button button-secondary button-compact"
                      href={buildWhatsAppHandoffUrl(
                        lead.guestContact,
                        `Halo ${lead.guestName}, terima kasih sudah menghubungi ${site.name}. Terkait pertanyaan Anda: "${lead.inquirySummary}" — ada yang bisa kami bantu untuk reservasi langsung?`
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
