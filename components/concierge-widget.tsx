"use client";

import { useState, type FormEvent } from "react";
import { Bot, CheckCircle2, ExternalLink, Send } from "lucide-react";

type Turn = {
  id: string;
  role: "guest" | "concierge";
  text: string;
  leadCaptured?: boolean;
};

const QUICK_PROMPTS = [
  "Berapa harga kamar & vila?",
  "Jam check-in dan check-out?",
  "Fasilitas apa saja yang tersedia?",
];

export function ConciergeWidget({
  orgSlug,
  propertyName,
  directBookingUrl,
}: {
  orgSlug: string;
  propertyName: string;
  directBookingUrl?: string | null;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([
    {
      id: "welcome",
      role: "concierge",
      text: `Halo! Selamat datang di ${propertyName}. Ada yang bisa kami bantu tentang kamar, harga direct-booking, fasilitas, atau paket acara?`,
    },
  ]);

  async function sendMessage(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setInput("");
    setTurns((prev) => [...prev, { id: `g-${Date.now()}`, role: "guest", text: clean }]);
    setBusy(true);
    try {
      const res = await fetch(`/api/concierge/public/${encodeURIComponent(orgSlug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean }),
      });
      const json = (await res.json().catch(() => null)) as {
        reply?: string;
        leadCaptured?: boolean;
        error?: string;
      } | null;
      setTurns((prev) => [
        ...prev,
        {
          id: `c-${Date.now()}`,
          role: "concierge",
          text: json?.reply || json?.error || "Maaf, terjadi kendala sementara. Silakan coba lagi.",
          leadCaptured: Boolean(json?.leadCaptured),
        },
      ]);
    } catch {
      setTurns((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "concierge", text: "Koneksi terganggu. Silakan kirim ulang pesan Anda." },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        maxWidth: "560px",
        margin: "0 auto",
        background: "var(--surface)",
        borderLeft: "1px solid var(--line-soft)",
        borderRight: "1px solid var(--line-soft)",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          padding: "14px 16px",
          background: "var(--navy)",
          color: "#fff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <span
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "999px",
              display: "grid",
              placeItems: "center",
              background: "rgba(255,255,255,0.14)",
              flexShrink: 0,
            }}
          >
            <Bot size={18} aria-hidden="true" />
          </span>
          <div style={{ minWidth: 0 }}>
            <strong style={{ display: "block", fontSize: "15px", lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {propertyName}
            </strong>
            <span style={{ fontSize: "12px", color: "var(--navy-text)" }}>H One Concierge AI · Online 24/7</span>
          </div>
        </div>
        {directBookingUrl && (
          <a
            href={directBookingUrl}
            target="_blank"
            rel="noreferrer"
            className="button button-primary"
            style={{ minHeight: "30px", fontSize: "12px", padding: "0 10px" }}
          >
            Book Direct <ExternalLink size={12} aria-hidden="true" />
          </a>
        )}
      </header>

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          background: "var(--bg)",
        }}
      >
        {turns.map((turn) => (
          <div
            key={turn.id}
            style={{
              alignSelf: turn.role === "guest" ? "flex-end" : "flex-start",
              maxWidth: "88%",
              padding: "10px 13px",
              borderRadius: "12px",
              background: turn.role === "guest" ? "var(--blue)" : "var(--surface)",
              color: turn.role === "guest" ? "#fff" : "var(--text)",
              border: turn.role === "guest" ? "none" : "1px solid var(--line)",
              whiteSpace: "pre-wrap",
              fontSize: "14px",
              lineHeight: 1.5,
            }}
          >
            <div>{turn.text}</div>
            {turn.leadCaptured && (
              <div style={{ marginTop: "6px", fontSize: "12px", color: "var(--green)", display: "flex", alignItems: "center", gap: "4px" }}>
                <CheckCircle2 size={13} aria-hidden="true" /> Kontak Anda sudah diteruskan ke tim reservasi kami.
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ padding: "8px 12px 0", display: "flex", flexWrap: "wrap", gap: "6px", background: "var(--surface)", borderTop: "1px solid var(--line-soft)" }}>
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={busy}
            onClick={() => sendMessage(prompt)}
            style={{
              border: "1px solid var(--line)",
              background: "var(--bg)",
              borderRadius: "999px",
              padding: "4px 10px",
              fontSize: "12px",
              color: "var(--text)",
            }}
          >
            {prompt}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex",
          gap: "8px",
          padding: "10px 12px 12px",
          background: "var(--surface)",
        }}
      >
        <input
          style={{
            flex: 1,
            padding: "9px 12px",
            borderRadius: "8px",
            border: "1px solid var(--control)",
            fontSize: "14px",
          }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tulis pertanyaan atau sertakan nomor WA Anda..."
          maxLength={1000}
        />
        <button type="submit" className="button button-primary" disabled={busy || !input.trim()} aria-label="Kirim pesan">
          <Send size={15} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
