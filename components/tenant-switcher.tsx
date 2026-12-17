"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Building2, ChevronDown, Plus } from "lucide-react";
import { Modal } from "@/components/ui";
import { useLocale } from "@/lib/i18n";
import type { PlanTier } from "@/lib/doku";

type TenantOrg = {
  id: string;
  name: string;
  slug: string;
  role: string;
  seoTier: PlanTier;
  propertyCount: number;
};

type TenantProperty = {
  id: string;
  name: string;
  domain: string | null;
  propertyType: string;
  city: string | null;
};

type TenantPayload = {
  neonConnected: boolean;
  organizations: TenantOrg[];
  activeOrg: TenantOrg | null;
  properties: TenantProperty[];
};

export function TenantSwitcher({
  demo,
  notify,
}: {
  demo: boolean;
  notify: (message: string) => void;
}) {
  const { t } = useLocale();
  const [tenant, setTenant] = useState<TenantPayload | null>(null);
  const [modalMode, setModalMode] = useState<"org" | "property" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo) return;
    fetch("/api/tenant", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TenantPayload | null) => {
        if (data?.neonConnected) setTenant(data);
      })
      .catch(() => {});
  }, [demo]);

  if (demo || !tenant?.neonConnected || !tenant.activeOrg) return null;

  async function switchOrg(organizationId: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch_org", organizationId }),
      });
      const data = (await res.json().catch(() => null)) as (TenantPayload & { error?: string }) | null;
      if (!res.ok || !data?.activeOrg) {
        notify(data?.error || t("Could not switch organization.", "Gagal mengganti organisasi."));
        return;
      }
      setTenant(data);
      notify(t(`Switched to ${data.activeOrg.name}.`, `Pindah ke ${data.activeOrg.name}.`));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const body =
        modalMode === "org"
          ? { action: "create_org", name: String(form.get("name") ?? "").trim() }
          : {
              action: "create_property",
              name: String(form.get("name") ?? "").trim(),
              domain: String(form.get("domain") ?? "").trim(),
              propertyType: String(form.get("propertyType") ?? "resort"),
              city: String(form.get("city") ?? "").trim(),
              directBookingUrl: String(form.get("directBookingUrl") ?? "").trim(),
            };

      const res = await fetch("/api/tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as (TenantPayload & { error?: string }) | null;
      if (!res.ok || !data?.activeOrg) {
        notify(data?.error || t("Could not save to Neon.", "Gagal menyimpan ke Neon."));
        return;
      }
      setTenant(data);
      setModalMode(null);
      notify(
        modalMode === "org"
          ? t(`Organization "${data.activeOrg.name}" created.`, `Organisasi "${data.activeOrg.name}" dibuat.`)
          : t("Hospitality property saved to Neon.", "Properti hospitality disimpan ke Neon.")
      );
    } finally {
      setBusy(false);
    }
  }

  const active = tenant.activeOrg;

  return (
    <>
      <div className="site-switcher" style={{ marginBottom: "0.5rem" }}>
        <div>
          <span>
            <Building2 size={11} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "3px" }} />
            {t("Organization", "Organisasi")} · {active.seoTier.toUpperCase()} ({active.propertyCount})
          </span>
          <strong>{active.name}</strong>
        </div>
        <ChevronDown size={16} aria-hidden="true" />
        <select
          aria-label={t("Select active organization", "Pilih organisasi aktif")}
          disabled={busy}
          value={active.id}
          onChange={(e) => switchOrg(e.target.value)}
        >
          {tenant.organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name} ({org.seoTier.toUpperCase()})
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: "flex", gap: "0.35rem", marginBottom: "0.75rem" }}>
        <button
          type="button"
          className="button button-quiet button-compact"
          style={{ flex: 1, justifyContent: "center" }}
          onClick={() => setModalMode("org")}
        >
          <Plus size={13} aria-hidden="true" /> {t("New Org", "Org Baru")}
        </button>
        <button
          type="button"
          className="button button-quiet button-compact"
          style={{ flex: 1, justifyContent: "center" }}
          onClick={() => setModalMode("property")}
        >
          <Plus size={13} aria-hidden="true" /> {t("Property", "Properti")}
        </button>
      </div>

      {modalMode === "org" && (
        <Modal
          title={t("New Hospitality Organization", "Organisasi Hospitality Baru")}
          subtitle={t("Create a new tenant workspace in Neon Postgres.", "Buat tenant organisasi baru di Neon Postgres.")}
          onClose={() => setModalMode(null)}
        >
          <form className="modal-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>{t("Organization / Group name", "Nama organisasi / grup")}</span>
              <input name="name" placeholder="Drini Park Group" maxLength={120} required />
            </label>
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => setModalMode(null)}>
                {t("Cancel", "Batal")}
              </button>
              <button type="submit" className="button button-primary" disabled={busy}>
                {busy ? t("Saving...", "Menyimpan...") : t("Create organization", "Buat organisasi")}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modalMode === "property" && (
        <Modal
          title={t("Add Hospitality Property", "Tambah Properti Hospitality")}
          subtitle={`${active.name} · ${t("Plan", "Paket")} ${active.seoTier.toUpperCase()}`}
          onClose={() => setModalMode(null)}
        >
          <form className="modal-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>{t("Property name", "Nama properti")}</span>
              <input name="name" placeholder="Drini Park Resort" maxLength={140} required />
            </label>
            <label className="field">
              <span>{t("Property type", "Tipe properti")}</span>
              <select name="propertyType" defaultValue="resort">
                <option value="resort">Resort</option>
                <option value="hotel">Hotel</option>
                <option value="villa">Villa</option>
                <option value="glamping">Glamping</option>
                <option value="destination_park">Destination Park / Wisata</option>
                <option value="restaurant">Restaurant / Beach Club</option>
              </select>
            </label>
            <label className="field">
              <span>{t("Domain (optional)", "Domain (opsional)")}</span>
              <input name="domain" placeholder="drinipark.com" />
            </label>
            <label className="field">
              <span>{t("City / Regency", "Kota / Kabupaten")}</span>
              <input name="city" placeholder="Gunungkidul" />
            </label>
            <label className="field">
              <span>{t("Direct booking URL (optional)", "URL booking langsung (opsional)")}</span>
              <input name="directBookingUrl" placeholder="https://drinipark.com/booking" />
            </label>
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => setModalMode(null)}>
                {t("Cancel", "Batal")}
              </button>
              <button type="submit" className="button button-primary" disabled={busy}>
                {busy ? t("Saving...", "Menyimpan...") : t("Save property", "Simpan properti")}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
