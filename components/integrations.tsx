"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, Download, ExternalLink, Link2, RefreshCw, Upload } from "lucide-react";
import { EmptyState, IntegrationRow, PanelHeading } from "@/components/ui";
import {
  fetchBacklinkSnapshots, fetchBingSites, fetchBingStatusAndReport, fetchGa4Properties, fetchGa4Report,
  importBacklinksSnapshot, messageOf, syncBingReport, syncGa4Report
} from "@/lib/api";
import {
  compareReferringDomains, exportBacklinksCsv, type BacklinkSnapshot, type BingReport, type DataClass, type Ga4Property, type Ga4Report
} from "@/lib/integrations";
import { DEMO_DOMAIN, type Site } from "@/lib/workspace";

const DATA_CLASS_LABELS: Record<DataClass, string> = {
  observed: "Observed · Data asli",
  estimated: "Estimated · Estimasi pihak ketiga",
  manual: "Manual · Catatan pemilik",
};

const fmtNum = (n: number, digits = 0) => n.toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtPct = (n: number | null) => n === null ? "–" : `${fmtNum(n * 100, 1)}%`;
const fmtDate = (iso: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

type IntegrationTab = "ga4" | "bing" | "backlinks";

/** Settings widget for Google Analytics 4. */
export function Ga4SettingsRow({
  site,
  demo,
  onChooseGa4,
  notify,
}: {
  site: Site;
  demo: boolean;
  onChooseGa4: (propertyId: string) => void;
  notify: (message: string) => void;
}) {
  const [properties, setProperties] = useState<Ga4Property[] | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(site.ga4PropertyId ?? "");
  const [busy, setBusy] = useState(false);

  if (demo) return <IntegrationRow name="Google Analytics 4" detail="Sesi, engagement, konversi landing page (observed)" state="Tidak di demo"/>;

  async function loadProperties() {
    setBusy(true); setError("");
    try {
      const list = await fetchGa4Properties();
      setProperties(list);
      if (!selected && list[0]) setSelected(list[0].propertyId);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  async function syncNow() {
    if (!selected.trim()) return notify("Pilih atau isi ID properti GA4 terlebih dahulu.");
    setBusy(true); setError("");
    onChooseGa4(selected.trim());
    try {
      await syncGa4Report(selected.trim(), 28);
      notify("Data GA4 (28 hari) berhasil disinkronkan.");
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="gsc">
      <div className="setting-row">
        <div>
          <strong>Google Analytics 4</strong>
          <span>{site.ga4PropertyId ? `Terhubung ke ${site.ga4PropertyId} (observed, baca saja).` : "Sesi, engagement rate, dan konversi per landing page (terpisah dari klik GSC)."}</span>
        </div>
        <div className="heading-actions">
          <a className="button button-secondary button-compact" href="/api/integrations/ga4/start"><Link2 size={14} aria-hidden="true"/> Izin GA4</a>
          <button type="button" className="button button-secondary button-compact" onClick={loadProperties} disabled={busy}>Muat properti</button>
        </div>
      </div>
      {error && <p className="gsc-error" role="alert"><AlertTriangle size={14} aria-hidden="true"/>{error}</p>}
      {site.domain !== DEMO_DOMAIN && (
        <div className="gsc-property">
          <label className="field">
            <span>Properti GA4 untuk {site.domain}</span>
            {properties?.length ? (
              <select value={selected} onChange={(e) => setSelected(e.target.value)} disabled={busy}>
                <option value="">Pilih properti GA4</option>
                {properties.map((p) => <option key={p.propertyId} value={p.propertyId}>{p.displayName} ({p.propertyId})</option>)}
              </select>
            ) : (
              <input value={selected} onChange={(e) => setSelected(e.target.value)} placeholder="properties/123456789" disabled={busy}/>
            )}
          </label>
          <button type="button" className="button button-primary" onClick={syncNow} disabled={busy || !selected.trim()}>
            <RefreshCw size={14} className={busy ? "spin" : undefined} aria-hidden="true"/> {busy ? "Menyinkronkan…" : "Simpan & sinkronkan"}
          </button>
        </div>
      )}
    </div>
  );
}

/** Settings widget for Bing Webmaster Tools. */
export function BingSettingsRow({
  site,
  demo,
  onChooseBing,
  notify,
}: {
  site: Site;
  demo: boolean;
  onChooseBing: (siteUrl: string) => void;
  notify: (message: string) => void;
}) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [sites, setSites] = useState<string[] | null>(null);
  const [selected, setSelected] = useState(site.bingSiteUrl ?? `https://${site.domain}/`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    fetchBingStatusAndReport().then((res) => { if (!cancelled) setConfigured(res.configured); }, () => { if (!cancelled) setConfigured(false); });
    return () => { cancelled = true; };
  }, [demo]);

  if (demo) return <IntegrationRow name="Bing Webmaster Tools" detail="Performa kueri & halaman Bing (observed)" state="Tidak di demo"/>;

  async function loadSites() {
    setBusy(true); setError("");
    try {
      const list = await fetchBingSites();
      setSites(list);
      if (list[0] && !site.bingSiteUrl) setSelected(list[0]);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  async function syncNow() {
    if (!selected.trim()) return;
    setBusy(true); setError("");
    onChooseBing(selected.trim());
    try {
      await syncBingReport(selected.trim());
      notify("Data Bing Webmaster berhasil disinkronkan.");
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="gsc">
      <div className="setting-row">
        <div>
          <strong>Bing Webmaster Tools</strong>
          <span>{configured === false ? "Isi BING_WEBMASTER_API_KEY di .env.local untuk sinkronisasi otomatis." : site.bingSiteUrl ? `Terhubung ke ${site.bingSiteUrl}.` : "API key Bing aktif. Pilih situs terverifikasi untuk sinkronisasi."}</span>
        </div>
        {configured ? (
          <button type="button" className="button button-secondary button-compact" onClick={loadSites} disabled={busy}>Muat situs Bing</button>
        ) : (
          <span className="tag">{configured === null ? "Memeriksa" : "Belum diatur"}</span>
        )}
      </div>
      {error && <p className="gsc-error" role="alert"><AlertTriangle size={14} aria-hidden="true"/>{error}</p>}
      {configured && site.domain !== DEMO_DOMAIN && (
        <div className="gsc-property">
          <label className="field">
            <span>URL situs di Bing Webmaster</span>
            {sites?.length ? (
              <select value={selected} onChange={(e) => setSelected(e.target.value)} disabled={busy}>
                {sites.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            ) : (
              <input value={selected} onChange={(e) => setSelected(e.target.value)} placeholder={`https://${site.domain}/`} disabled={busy}/>
            )}
          </label>
          <button type="button" className="button button-primary" onClick={syncNow} disabled={busy || !selected.trim()}>
            <RefreshCw size={14} className={busy ? "spin" : undefined} aria-hidden="true"/> {busy ? "Menyinkronkan…" : "Simpan & sinkronkan"}
          </button>
        </div>
      )}
    </div>
  );
}

/** Main Phase 4 view: GA4 (Observed), Bing Webmaster (Observed), and Backlink Snapshots (Observed vs Estimated). */
export function IntegrationsHub({ site, demo, notify }: { site: Site; demo: boolean; notify: (message: string) => void }) {
  const isDemoSite = demo || site.domain === DEMO_DOMAIN;
  const [tab, setTab] = useState<IntegrationTab>("backlinks");

  // GA4 state
  const [ga4, setGa4] = useState<Ga4Report | null>(null);
  const [ga4Busy, setGa4Busy] = useState(false);
  const [ga4Error, setGa4Error] = useState("");

  // Bing state
  const [bing, setBing] = useState<BingReport | null>(null);
  const [bingConfigured, setBingConfigured] = useState(false);
  const [bingBusy, setBingBusy] = useState(false);
  const [bingError, setBingError] = useState("");

  // Backlinks state
  const [snapshots, setSnapshots] = useState<BacklinkSnapshot[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [provider, setProvider] = useState("Google Search Console Links");
  const [dataClass, setDataClass] = useState<DataClass>("observed");
  const [blBusy, setBlBusy] = useState(false);
  const csvInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isDemoSite) return;
    let cancelled = false;
    if (site.ga4PropertyId) {
      fetchGa4Report(site.ga4PropertyId).then((r) => { if (!cancelled) setGa4(r); }, () => undefined);
    }
    fetchBingStatusAndReport(site.bingSiteUrl).then((res) => {
      if (!cancelled) { setBingConfigured(res.configured); setBing(res.report); }
    }, () => undefined);
    fetchBacklinkSnapshots(site.id).then((res) => {
      if (!cancelled) { setSnapshots(res.snapshots); setSelectedSnapshotId(res.snapshots[0]?.id ?? null); }
    }, () => undefined);
    return () => { cancelled = true; };
  }, [site.id, site.ga4PropertyId, site.bingSiteUrl, isDemoSite]);

  async function refreshGa4() {
    if (!site.ga4PropertyId) return;
    setGa4Busy(true); setGa4Error("");
    try { setGa4(await syncGa4Report(site.ga4PropertyId, 28)); notify("Data GA4 diperbarui."); }
    catch (e) { setGa4Error(messageOf(e)); }
    finally { setGa4Busy(false); }
  }

  async function refreshBing() {
    if (!site.bingSiteUrl) return;
    setBingBusy(true); setBingError("");
    try { setBing(await syncBingReport(site.bingSiteUrl)); notify("Data Bing Webmaster diperbarui."); }
    catch (e) { setBingError(messageOf(e)); }
    finally { setBingBusy(false); }
  }

  async function handleBacklinkCsv(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const csv = await file.text();
    input.value = "";
    setBlBusy(true);
    try {
      const res = await importBacklinksSnapshot({ siteId: site.id, csv, provider, dataClass });
      setSnapshots(res.snapshots);
      setSelectedSnapshotId(res.snapshot.id);
      notify(`Snapshot backlink tersimpan: ${res.snapshot.totalLinks} tautan dari ${res.snapshot.referringDomains} domain perujuk${res.skipped ? ` (${res.skipped} baris dilewati)` : ""}.`);
    } catch (err) {
      notify(messageOf(err));
    } finally {
      setBlBusy(false);
    }
  }

  const snapIdx = selectedSnapshotId ? snapshots.findIndex((s) => s.id === selectedSnapshotId) : 0;
  const currentSnap = snapshots[snapIdx >= 0 ? snapIdx : 0] ?? null;
  const previousSnap = currentSnap && snapIdx >= 0 ? snapshots[snapIdx + 1] ?? null : null;
  const domainDiff = currentSnap && previousSnap ? compareReferringDomains(currentSnap, previousSnap) : null;

  function downloadBacklinks() {
    if (!currentSnap) return;
    const { filename, csv } = exportBacklinksCsv(currentSnap, site.domain);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
    notify(`Backlink diekspor ke ${filename}.`);
  }

  return <>
    {isDemoSite && (
      <div className="notice">
        <AlertTriangle size={18} aria-hidden="true"/>
        <div>
          <strong>Data integrasi hanya untuk website milik Anda</strong>
          <span>Tambahkan website Anda di halaman Website untuk menghubungkan GA4, Bing Webmaster, dan mengimpor snapshot backlink.</span>
        </div>
        {!demo && <a className="button button-secondary" href="#sites">Tambah website</a>}
      </div>
    )}

    <div className="subtab-bar">
      <div className="segmented" role="tablist" aria-label="Sumber data tambahan">
        <button type="button" role="tab" aria-selected={tab === "backlinks"} onClick={() => setTab("backlinks")}>Backlink ({snapshots.length})</button>
        <button type="button" role="tab" aria-selected={tab === "ga4"} onClick={() => setTab("ga4")}>Google Analytics 4</button>
        <button type="button" role="tab" aria-selected={tab === "bing"} onClick={() => setTab("bing")}>Bing Webmaster</button>
      </div>
    </div>

    {tab === "ga4" && (
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Google Analytics 4 — Landing Page</h2>
            <p>
              <span className="tag tag-good">Observed · Data asli GA4</span> · Sesi dan engagement tidak pernah digabung dengan klik Search Console.
            </p>
          </div>
          {!isDemoSite && site.ga4PropertyId && (
            <button type="button" className="button button-secondary" onClick={refreshGa4} disabled={ga4Busy}>
              <RefreshCw size={15} className={ga4Busy ? "spin" : undefined} aria-hidden="true"/> {ga4Busy ? "Menyinkronkan…" : "Sinkronkan GA4"}
            </button>
          )}
        </div>

        {ga4Error && <p className="gsc-error" role="alert" style={{ marginTop: 12 }}><AlertTriangle size={15} aria-hidden="true"/>{ga4Error}</p>}

        {!site.ga4PropertyId ? (
          <EmptyState title="GA4 belum dipilih" text="Hubungkan izin baca GA4 dan pilih properti di halaman Pengaturan.">
            <a className="button button-primary" href="#settings">Buka Pengaturan</a>
          </EmptyState>
        ) : !ga4 ? (
          <EmptyState title="Belum ada data GA4 tersinkron" text={`Properti ${site.ga4PropertyId} siap disinkronkan (28 hari terakhir).`}>
            <button type="button" className="button button-primary" onClick={refreshGa4} disabled={ga4Busy}>Sinkronkan sekarang</button>
          </EmptyState>
        ) : (
          <>
            <p className="footnote" style={{ marginTop: 10 }}>
              Periode: {ga4.start} – {ga4.end} · Disinkronkan {fmtDate(ga4.syncedAt)} · Properti {ga4.propertyId}
            </p>
            <dl className="panel kpi-strip" style={{ marginTop: 12 }}>
              <div className="kpi"><dt>Sesi</dt><dd><span className="kpi-value">{fmtNum(ga4.totals.sessions)}</span></dd></div>
              <div className="kpi"><dt>Engaged Sessions</dt><dd><span className="kpi-value">{fmtNum(ga4.totals.engagedSessions)}</span></dd></div>
              <div className="kpi"><dt>Engagement Rate</dt><dd><span className="kpi-value">{fmtPct(ga4.totals.engagementRate)}</span></dd></div>
              <div className="kpi"><dt>Konversi</dt><dd><span className="kpi-value">{fmtNum(ga4.totals.conversions)}</span></dd></div>
            </dl>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Landing Page</th><th className="num">Sesi</th><th className="num">Engaged</th><th className="num">Engagement</th><th className="num">Konversi</th></tr></thead>
                <tbody>
                  {ga4.landingPages.map((row) => (
                    <tr key={row.pagePath}>
                      <td>{row.pagePath}</td>
                      <td className="num">{fmtNum(row.sessions)}</td>
                      <td className="num">{fmtNum(row.engagedSessions)}</td>
                      <td className="num">{fmtPct(row.engagementRate)}</td>
                      <td className="num">{fmtNum(row.conversions)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    )}

    {tab === "bing" && (
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Bing Webmaster Tools</h2>
            <p><span className="tag tag-good">Observed · Data asli Bing</span> · Data pencarian Bing disimpan terpisah dari Google Search Console.</p>
          </div>
          {!isDemoSite && bingConfigured && site.bingSiteUrl && (
            <button type="button" className="button button-secondary" onClick={refreshBing} disabled={bingBusy}>
              <RefreshCw size={15} className={bingBusy ? "spin" : undefined} aria-hidden="true"/> {bingBusy ? "Menyinkronkan…" : "Sinkronkan Bing"}
            </button>
          )}
        </div>

        {bingError && <p className="gsc-error" role="alert" style={{ marginTop: 12 }}><AlertTriangle size={15} aria-hidden="true"/>{bingError}</p>}

        {!bingConfigured || !site.bingSiteUrl ? (
          <EmptyState title="Bing Webmaster belum terhubung" text="Isi BING_WEBMASTER_API_KEY di .env.local lalu pilih URL situs Anda di halaman Pengaturan.">
            <a className="button button-primary" href="#settings">Buka Pengaturan</a>
          </EmptyState>
        ) : !bing ? (
          <EmptyState title="Belum ada data Bing tersinkron" text={`Situs ${site.bingSiteUrl} siap disinkronkan.`}>
            <button type="button" className="button button-primary" onClick={refreshBing} disabled={bingBusy}>Sinkronkan sekarang</button>
          </EmptyState>
        ) : (
          <>
            <p className="footnote" style={{ marginTop: 10 }}>
              Periode: {bing.start} – {bing.end} · Disinkronkan {fmtDate(bing.syncedAt)} · {bing.siteUrl}
            </p>
            <dl className="panel kpi-strip" style={{ marginTop: 12 }}>
              <div className="kpi"><dt>Klik Bing</dt><dd><span className="kpi-value">{fmtNum(bing.totals.clicks)}</span></dd></div>
              <div className="kpi"><dt>Tayangan Bing</dt><dd><span className="kpi-value">{fmtNum(bing.totals.impressions)}</span></dd></div>
              <div className="kpi"><dt>CTR</dt><dd><span className="kpi-value">{fmtPct(bing.totals.ctr)}</span></dd></div>
              <div className="kpi"><dt>Posisi rata-rata</dt><dd><span className="kpi-value">{bing.totals.position !== null ? fmtNum(bing.totals.position, 1) : "–"}</span></dd></div>
            </dl>
            <div className="two-columns">
              <div>
                <h3 className="diff-heading">Kueri teratas Bing</h3>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Kueri</th><th className="num">Klik</th><th className="num">Tayangan</th></tr></thead>
                    <tbody>{bing.queries.map((q) => <tr key={q.key}><td>{q.key}</td><td className="num">{fmtNum(q.clicks)}</td><td className="num">{fmtNum(q.impressions)}</td></tr>)}</tbody>
                  </table>
                </div>
              </div>
              <div>
                <h3 className="diff-heading">Halaman teratas Bing</h3>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Halaman</th><th className="num">Klik</th><th className="num">Tayangan</th></tr></thead>
                    <tbody>{bing.pages.map((p) => <tr key={p.key}><td>{p.key}</td><td className="num">{fmtNum(p.clicks)}</td><td className="num">{fmtNum(p.impressions)}</td></tr>)}</tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    )}

    {tab === "backlinks" && <>
      <section className="panel">
        <PanelHeading
          title="Impor Snapshot Backlink (CSV)"
          note="Pisahkan dengan jelas antara data observasi resmi (GSC Links / Bing) dan estimasi pihak ketiga (Ahrefs / Semrush / Moz). Tidak ada fitur tukar backlink otomatis."
        />
        <div className="audit-form">
          <label className="field">
            <span>Sumber / Provider</span>
            <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="mis. Google Search Console Links atau Ahrefs CSV" disabled={isDemoSite || blBusy}/>
          </label>
          <label className="field">
            <span>Klasifikasi data</span>
            <select value={dataClass} onChange={(e) => setDataClass(e.target.value as DataClass)} disabled={isDemoSite || blBusy}>
              <option value="observed">Observed — Data resmi (GSC / Bing)</option>
              <option value="estimated">Estimated — Estimasi pihak ketiga</option>
              <option value="manual">Manual — Catatan pemilik</option>
            </select>
          </label>
          <div>
            <button type="button" className="button button-primary" onClick={() => csvInput.current?.click()} disabled={isDemoSite || blBusy}>
              <Upload size={15} aria-hidden="true"/> {blBusy ? "Mengimpor…" : "Pilih CSV Backlink"}
            </button>
            <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={handleBacklinkCsv}/>
          </div>
        </div>
        <p className="footnote" style={{ marginTop: 10 }}>
          Kolom yang dikenali: <code>Source URL</code> (wajib), <code>Target URL</code>, <code>Anchor</code>, <code>Rel</code>, <code>First Seen</code>, <code>Last Seen</code>.
        </p>
      </section>

      {currentSnap ? <>
        <div className="report-bar" style={{ marginTop: 16 }}>
          <p>
            <span className={`tag ${currentSnap.dataClass === "observed" ? "tag-good" : "status-review"}`}>{DATA_CLASS_LABELS[currentSnap.dataClass]}</span>{" "}
            · Sumber: <strong>{currentSnap.provider}</strong> · Dicatat {fmtDate(currentSnap.capturedAt)}
          </p>
          <div className="heading-actions">
            {snapshots.length > 1 && (
              <select className="status-select" aria-label="Pilih snapshot backlink" value={currentSnap.id} onChange={(e) => setSelectedSnapshotId(e.target.value)}>
                {snapshots.map((s) => <option key={s.id} value={s.id}>{fmtDate(s.capturedAt)} ({s.provider})</option>)}
              </select>
            )}
            <button type="button" className="button button-secondary" onClick={downloadBacklinks}><Download size={15} aria-hidden="true"/> Ekspor CSV</button>
          </div>
        </div>

        <dl className="panel kpi-strip">
          <div className="kpi"><dt>Total Tautan</dt><dd><span className="kpi-value">{fmtNum(currentSnap.totalLinks)}</span></dd></div>
          <div className="kpi"><dt>Domain Perujuk</dt><dd><span className="kpi-value">{fmtNum(currentSnap.referringDomains)}</span></dd></div>
          <div className="kpi"><dt>Domain Baru</dt><dd><span className="kpi-value good">{domainDiff ? `+${domainDiff.newDomains.length}` : "–"}</span></dd></div>
          <div className="kpi"><dt>Domain Hilang</dt><dd><span className={`kpi-value ${domainDiff && domainDiff.lostDomains.length > 0 ? "bad" : ""}`}>{domainDiff ? `-${domainDiff.lostDomains.length}` : "–"}</span></dd></div>
        </dl>

        {domainDiff && (
          <section className="panel" style={{ marginBottom: 16 }}>
            <PanelHeading
              title="Perubahan Domain Perujuk"
              note={`Dibandingkan dengan snapshot ${fmtDate(domainDiff.previousCapturedAt)} (${domainDiff.retainedCount} domain bertahan).`}
            />
            <div className="two-columns" style={{ marginTop: 12 }}>
              <div>
                <h3 className="diff-heading">Domain baru ({domainDiff.newDomains.length})</h3>
                {domainDiff.newDomains.length ? (
                  <div className="chip-list">{domainDiff.newDomains.slice(0, 20).map((d) => <span key={d} className="tag tag-good">{d}</span>)}</div>
                ) : <p className="quiet">Tidak ada domain perujuk baru.</p>}
              </div>
              <div>
                <h3 className="diff-heading">Domain hilang ({domainDiff.lostDomains.length})</h3>
                {domainDiff.lostDomains.length ? (
                  <div className="chip-list">{domainDiff.lostDomains.slice(0, 20).map((d) => <span key={d} className="tag severity-high">{d}</span>)}</div>
                ) : <p className="quiet">Tidak ada domain perujuk yang hilang.</p>}
              </div>
            </div>
          </section>
        )}

        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Domain Perujuk</th><th>URL Sumber</th><th>URL Target</th><th>Anchor</th><th>Rel</th></tr></thead>
              <tbody>
                {currentSnap.links.slice(0, 100).map((l, idx) => (
                  <tr key={`${l.sourceUrl}-${l.targetUrl}-${idx}`}>
                    <td><strong>{l.sourceDomain}</strong></td>
                    <td><a href={l.sourceUrl} target="_blank" rel="noreferrer">{l.sourceUrl.slice(0, 55)} <ExternalLink size={12} aria-hidden="true"/></a></td>
                    <td><code>{l.targetUrl}</code></td>
                    <td>{l.anchor || <span className="muted-text">–</span>}</td>
                    <td>{l.rel || <span className="muted-text">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {currentSnap.links.length > 100 && <p className="footnote">Menampilkan 100 tautan pertama dari {currentSnap.links.length}. Gunakan Ekspor CSV untuk daftar lengkap.</p>}
        </section>
      </> : (
        <section className="panel"><EmptyState title="Belum ada snapshot backlink" text="Impor file CSV backlink dari Search Console, Bing Webmaster, atau penyedia pilihan Anda untuk mulai melacak domain perujuk baru & hilang."/></section>
      )}
    </>}
  </>;
}
