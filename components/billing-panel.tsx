"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Database, ExternalLink, ShieldCheck } from "lucide-react";
import { IntegrationRow, PanelHeading } from "@/components/ui";
import { HONE_SEO_PLANS, type PlanTier } from "@/lib/doku";
import { formatIdr } from "@/lib/entitlements";
import { useLocale } from "@/lib/i18n";

type BillingStatus = {
  activeTier: PlanTier;
  organizationId?: string | null;
  organizationName?: string | null;
  neon: { configured: boolean; connected: boolean; error?: string };
  doku: { configured: boolean; env: "sandbox" | "production"; webhookPath: string };
};

const PAID_TIERS: Exclude<PlanTier, "free">[] = ["starter", "pro", "group"];

export function BillingPanel({
  demo,
  notify,
}: {
  demo: boolean;
  notify: (message: string) => void;
}) {
  const { t } = useLocale();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [loadingTier, setLoadingTier] = useState<PlanTier | null>(null);
  const [lastPayment, setLastPayment] = useState<{ invoiceNumber: string; paymentUrl: string } | null>(null);

  useEffect(() => {
    if (demo) return;
    fetch("/api/billing/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: BillingStatus | null) => {
        if (json) setStatus(json);
      })
      .catch(() => {});
  }, [demo]);

  async function startDokuCheckout(tier: Exclude<PlanTier, "free">) {
    if (demo) {
      notify(t("DOKU checkout is disabled in demo mode.", "Checkout DOKU nonaktif di mode demo."));
      return;
    }
    const email = customerEmail.trim();
    if (!email || !email.includes("@")) {
      notify(t("Enter a valid billing email before starting DOKU checkout.", "Masukkan email billing yang valid sebelum memulai checkout DOKU."));
      return;
    }
    setLoadingTier(tier);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier,
          customerName: customerName.trim() || status?.organizationName || "H One Hospitality",
          customerEmail: email,
          organizationId: status?.organizationId ?? undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        invoiceNumber?: string;
        paymentUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.paymentUrl || !json.invoiceNumber) {
        notify(json.error || t("Could not create DOKU checkout link.", "Gagal membuat link pembayaran DOKU."));
        return;
      }
      setLastPayment({ invoiceNumber: json.invoiceNumber, paymentUrl: json.paymentUrl });
      notify(t(`DOKU invoice ${json.invoiceNumber} created.`, `Invoice DOKU ${json.invoiceNumber} berhasil dibuat.`));
      window.open(json.paymentUrl, "_blank", "noopener,noreferrer");
    } catch {
      notify(t("Network error while contacting DOKU checkout endpoint.", "Gagal menghubungi endpoint DOKU checkout."));
    } finally {
      setLoadingTier(null);
    }
  }

  const activeTier = status?.activeTier ?? "free";
  const neonState = demo
    ? t("Local / Demo", "Lokal / Demo")
    : status?.neon.connected
      ? t("Connected", "Tersambung")
      : status?.neon.configured
        ? t("Error", "Error")
        : t("Not set (SQLite fallback)", "Belum diisi (pakai SQLite)");

  const dokuState = demo
    ? t("Not in demo", "Tidak di demo")
    : status?.doku.configured
      ? `${t("Ready", "Siap")} (${status.doku.env})`
      : t("Needs env keys", "Butuh env key");

  return (
    <section className="panel" style={{ marginTop: "1rem" }}>
      <PanelHeading
        title={t("H One SaaS Billing (DOKU) & Neon Postgres", "Billing SaaS H One (DOKU) & Neon Postgres")}
        note={t(
          "Manage your H One Hospitality plan, DOKU Checkout upgrades, and Neon Serverless Postgres status.",
          "Kelola paket H One Hospitality, upgrade via DOKU Checkout, dan status Neon Serverless Postgres."
        )}
      />

      <IntegrationRow
        name="Neon Serverless Postgres"
        detail={
          status?.neon.error
            ? status.neon.error
            : t("Shared multi-tenant database for all 5 H One Hospitality SaaS products (DATABASE_URL).", "Database multi-tenant bersama untuk semua 5 produk SaaS H One Hospitality (DATABASE_URL).")
        }
        state={neonState}
      />
      <IntegrationRow
        name="DOKU Checkout (Jokul)"
        detail={t(
          `Webhook endpoint: ${status?.doku.webhookPath ?? "/api/billing/doku/webhook"} (HMAC-SHA256 verified).`,
          `Endpoint webhook: ${status?.doku.webhookPath ?? "/api/billing/doku/webhook"} (verifikasi HMAC-SHA256).`
        )}
        state={dokuState}
      />

      <div className="two-columns" style={{ marginTop: "1rem" }}>
        <label className="field">
          <span>{t("Property / Company name", "Nama properti / perusahaan")}</span>
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Drini Park Resort"
          />
        </label>
        <label className="field">
          <span>{t("Billing email (for DOKU invoice)", "Email billing (untuk invoice DOKU)")}</span>
          <input
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            placeholder="finance@drinipark.com"
          />
        </label>
      </div>

      <div className="list" style={{ marginTop: "1rem" }}>
        {PAID_TIERS.map((tier) => {
          const plan = HONE_SEO_PLANS[tier];
          const isCurrent = activeTier === tier;
          return (
            <div className="list-row" key={tier}>
              <div className="list-main">
                <strong>
                  {plan.name} · {formatIdr(plan.priceIdr)}/{t("mo", "bln")}
                </strong>
                <span>
                  {plan.limits.max_properties} {t("properties", "properti")} · {plan.limits.max_audit_urls}{" "}
                  {t("audit URLs/run", "URL audit/run")} · {plan.limits.max_ai_credits_monthly}{" "}
                  {t("AI credits/mo", "kredit AI/bln")}
                </span>
              </div>
              {isCurrent ? (
                <span className="tag tag-good">
                  <CheckCircle2 size={13} aria-hidden="true" /> {t("Active", "Aktif")}
                </span>
              ) : (
                <button
                  type="button"
                  className="button button-primary button-compact"
                  disabled={loadingTier !== null}
                  onClick={() => startDokuCheckout(tier)}
                >
                  <CreditCard size={14} aria-hidden="true" />{" "}
                  {loadingTier === tier ? t("Creating...", "Membuat...") : t("Pay with DOKU", "Bayar via DOKU")}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {lastPayment && (
        <div className="notice" style={{ marginTop: "1rem" }}>
          <ShieldCheck size={18} aria-hidden="true" />
          <div>
            <strong>{t("DOKU payment link ready", "Link pembayaran DOKU siap")}</strong>
            <span>
              Invoice <code>{lastPayment.invoiceNumber}</code>
            </span>
          </div>
          <a className="button button-secondary" href={lastPayment.paymentUrl} target="_blank" rel="noreferrer">
            {t("Open DOKU", "Buka DOKU")} <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      )}

      <p className="footnote" style={{ marginTop: "0.75rem" }}>
        <Database size={13} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "4px" }} />
        {t(
          "Current active plan: Free / Pilot (1 property, 5 audit URLs/run, 5 AI credits/mo). Run `node scripts/migrate-neon.mjs` after setting DATABASE_URL.",
          "Paket aktif saat ini: Free / Pilot (1 properti, 5 URL audit/run, 5 kredit AI/bln). Jalankan `node scripts/migrate-neon.mjs` setelah mengisi DATABASE_URL."
        )}
      </p>
    </section>
  );
}
