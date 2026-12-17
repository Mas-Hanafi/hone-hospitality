"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, Link2, RefreshCw, Unplug } from "lucide-react";
import { shortDate, TrendCharts } from "@/components/trend-chart";
import { EmptyState, Kpi, PanelHeading, type Change } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useLocale } from "@/lib/i18n";
import { ctr, demoReport, PERIODS, propertyMatches, type BreakdownRow, type Period, type Property, type Report } from "@/lib/search-console";
import { DEMO_DOMAIN, type Site } from "@/lib/workspace";

const PROPERTY_URL = "/api/search-console";
const ACCOUNT_URL = "/api/integrations/google";
type Status = { configured: boolean; connected: boolean };

const syncNow = (property: string) => api(PROPERTY_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ property }) });

/** Performance block on the Overview. `children` sits beside the chart. */
export function SearchPerformance({ site, notify, children }: { site: Site; notify: (message: string) => void; children: ReactNode }) {
  const { intlLocale, t } = useLocale();
  const format = (value: number, digits = 0) => value.toLocaleString(intlLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const percent = (value: number | null) => value === null ? "–" : `${format(value * 100, 2)}%`;
  const position = (value: number | null) => value === null ? "–" : format(value, 1);

  function relativeChange(now: number, before: number | undefined): Change {
    return before && now !== before ? { text: `${format(Math.abs(now - before) / before * 100, 1)}%`, rising: now > before, good: now > before } : undefined;
  }
  function pointChange(now: number | null, before: number | null | undefined, digits: number, unit: string, lowerIsBetter = false): Change {
    if (now === null || before === null || before === undefined) return undefined;
    const difference = now - before;
    if (Math.abs(difference) < 0.5 / 10 ** digits) return undefined;
    return { text: `${format(Math.abs(difference), digits)}${unit}`, rising: difference > 0, good: lowerIsBetter ? difference < 0 : difference > 0 };
  }

  const isDemo = site.domain === DEMO_DOMAIN;
  const property = isDemo ? undefined : site.gscProperty;
  const [days, setDays] = useState<Period>(28);
  const [version, setVersion] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [loaded, setLoaded] = useState<{ property: string; days: Period; report: Report | null; error: string } | null>(null);

  useEffect(() => {
    if (!property) return;
    const request = new AbortController();
    api<Report | null>(`${PROPERTY_URL}?${new URLSearchParams({ property, days: String(days) })}`, { signal: request.signal })
      .then((report) => ({ report, error: "" }), (error) => ({ report: null, error: messageOf(error) }))
      .then((result) => { if (!request.signal.aborted) setLoaded({ property, days, ...result }); });
    return () => request.abort();
  }, [property, days, version]);

  async function sync() {
    if (!property) return;
    setSyncing(true);
    try { await syncNow(property); setVersion((v) => v + 1); notify(t("Search Console data updated.", "Data Search Console diperbarui.")); }
    catch (error) { notify(messageOf(error)); }
    finally { setSyncing(false); }
  }

  const current = loaded?.property === property ? loaded : null;
  const report = isDemo ? demoReport(days) : current?.report;
  const syncButton = <button className="button button-secondary" onClick={sync} disabled={syncing}><RefreshCw size={15} className={syncing ? "spin" : undefined} aria-hidden="true"/> {syncing ? t("Syncing…", "Menyinkronkan…") : t("Sync", "Sinkronkan")}</button>;

  let empty: ReactNode = null;
  if (isDemo) empty = null;
  else if (!property) empty = <EmptyState title={t("Not connected to Search Console", "Belum terhubung ke Search Console")} text={t("Clicks, impressions, and position appear here once a property is selected.", "Klik, tayangan, dan posisi muncul di sini setelah properti dipilih.")}><a className="button button-primary" href="#settings"><Link2 size={15} aria-hidden="true"/> {t("Connect Search Console", "Hubungkan Search Console")}</a></EmptyState>;
  else if (!current) empty = <EmptyState title={t("Loading data…", "Memuat data…")} text={property}/>;
  else if (current.error) empty = <EmptyState title={t("Failed to load data", "Data gagal dimuat")} text={current.error}><button className="button button-secondary" onClick={() => setVersion((v) => v + 1)}><RefreshCw size={15} aria-hidden="true"/> {t("Try again", "Coba lagi")}</button></EmptyState>;
  else if (!report) empty = <EmptyState title={t("No synced data yet", "Belum ada data tersinkron")} text={t(`Fetch ${property} data from Google.`, `Ambil data ${property} dari Google.`)}>{syncButton}</EmptyState>;
  else if (!report.daily.length) empty = <EmptyState title={t("Google has no data for this property yet", "Google belum punya data untuk properti ini")} text={t("New properties usually take a few days to collect search data.", "Properti baru biasanya baru berisi data setelah beberapa hari.")}/>;

  const totals = report?.totals;
  const previous = report?.previous ?? null;
  return <div className={!isDemo && report && current?.days !== days ? "is-stale" : undefined}>
    {report && <div className="report-bar">
      <p>{shortDate(report.start, intlLocale)} – {shortDate(report.end, intlLocale)} · {isDemo ? t("sample numbers", "angka contoh") : `${t("synced", "disinkronkan")} ${new Date(report.syncedAt).toLocaleString(intlLocale, { dateStyle: "medium", timeStyle: "short" })}`}{!empty && (previous ? t(" · vs previous period", " · dibandingkan periode sebelumnya") : t(" · no comparison period yet", " · belum ada periode pembanding"))}</p>
      <div className="heading-actions"><div className="segmented" role="group" aria-label={t("Date range", "Periode")}>{PERIODS.map((p) => <button key={p} aria-pressed={p === days} onClick={() => setDays(p)}>{p} {t("days", "hari")}</button>)}</div>{!isDemo && syncButton}</div>
    </div>}
    {totals && !empty && <dl className="panel kpi-strip">
      <Kpi title={t("Clicks", "Klik")} value={format(totals.clicks)} change={relativeChange(totals.clicks, previous?.clicks)}/>
      <Kpi title={t("Impressions", "Tayangan")} value={format(totals.impressions)} change={relativeChange(totals.impressions, previous?.impressions)}/>
      <Kpi title={t("Average CTR", "CTR rata-rata")} value={percent(ctr(totals))} change={pointChange(scale(ctr(totals)), previous && scale(ctr(previous)), 2, t(" pts", " poin"))}/>
      <Kpi title={t("Average position", "Posisi rata-rata")} value={position(totals.position)} change={pointChange(totals.position, previous?.position, 1, "", true)}/>
    </dl>}
    <div className="overview-grid">
      <section className="panel"><PanelHeading title={t("Search trend", "Tren pencarian")} note={t("Google Web search, dates in Pacific time", "Penelusuran web Google, tanggal menurut waktu Pasifik")}/>
        {empty ? <div className="panel-empty">{empty}</div> : report && <><TrendCharts days={report.daily}/>
          <details className="data-table"><summary>{t("View daily numbers", "Lihat angka per hari")}</summary><div className="table-wrap" tabIndex={0} role="region" aria-label={t("Daily numbers", "Angka per hari")}><table><thead><tr><th>{t("Date", "Tanggal")}</th><th className="num">{t("Clicks", "Klik")}</th><th className="num">{t("Impressions", "Tayangan")}</th><th className="num">CTR</th><th className="num">{t("Position", "Posisi")}</th></tr></thead><tbody>{[...report.daily].reverse().map((d) => <tr key={d.date}><td>{shortDate(d.date, intlLocale)}</td><td className="num">{format(d.clicks)}</td><td className="num">{format(d.impressions)}</td><td className="num">{percent(ctr(d))}</td><td className="num">{position(d.position)}</td></tr>)}</tbody></table></div></details></>}
      </section>
      {children}
    </div>
    {report && !empty && <div className="breakdown-grid">
      <Breakdown title={t("Top queries", "Kueri teratas")} note={t("Google hides rare queries, so row totals may be lower than property totals.", "Google menyembunyikan kueri yang jarang, jadi jumlahnya bisa di bawah total.")} heading={t("Query", "Kueri")} rows={report.queries}/>
      <Breakdown title={t("Top pages", "Halaman teratas")} note={t("Aggregated per page, so totals can differ from property totals.", "Dihitung per halaman, jadi jumlahnya bisa berbeda dari total.")} heading={t("Page", "Halaman")} rows={report.pages} label={pagePath}/>
    </div>}
  </div>;
}
const scale = (value: number | null) => value === null ? null : value * 100;
function pagePath(url: string) { try { const { pathname, search } = new URL(url); return decodeURI(pathname + search); } catch { return url; } }

function Breakdown({ title, note, heading, rows, label = (key) => key }: { title: string; note: string; heading: string; rows: BreakdownRow[]; label?: (key: string) => string }) {
  const { intlLocale, t } = useLocale();
  const format = (value: number, digits = 0) => value.toLocaleString(intlLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const percent = (value: number | null) => value === null ? "–" : `${format(value * 100, 2)}%`;
  const position = (value: number | null) => value === null ? "–" : format(value, 1);

  return <section className="panel"><PanelHeading title={title} note={note}/>
    {rows.length ? <div className="table-wrap"><table className="breakdown"><thead><tr><th>{heading}</th><th className="num">{t("Clicks", "Klik")}</th><th className="num">{t("Impressions", "Tayangan")}</th><th className="num">CTR</th><th className="num">{t("Position", "Posisi")}</th></tr></thead><tbody>{rows.map((r) => <tr key={r.key}><td title={r.key}>{label(r.key)}</td><td className="num">{format(r.clicks)}</td><td className="num">{format(r.impressions)}</td><td className="num">{percent(ctr(r))}</td><td className="num">{position(r.position)}</td></tr>)}</tbody></table></div> : <EmptyState title={t("No data", "Tidak ada data")} text={t("Google returned no rows for this period.", "Google tidak mengembalikan baris untuk periode ini.")}/>}
  </section>;
}

/** Search Console block in Settings: account, property choice, and first sync. */
export function SearchConsoleSettings({ site, notify, onChoose, onSynced }: { site: Site; notify: (message: string) => void; onChoose: (property: string) => void; onSynced: () => void }) {
  const { t } = useLocale();
  const [status, setStatus] = useState<Status | null>(null);
  const [properties, setProperties] = useState<Property[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<{ siteId: string; property: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await api<Status>(ACCOUNT_URL);
        if (cancelled) return;
        setStatus(next);
        if (!next.connected) return;
        const list = await api<Property[]>(`${PROPERTY_URL}/properties`);
        if (!cancelled) setProperties(list);
      } catch (e) {
        if (cancelled) return;
        setError(messageOf(e));
        api<Status>(ACCOUNT_URL).then((next) => { if (!cancelled) setStatus(next); }, () => undefined);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const suggested = site.gscProperty ?? properties?.find((p) => propertyMatches(p.siteUrl, site.domain))?.siteUrl ?? "";
  const selected = picked?.siteId === site.id ? picked.property : suggested;
  const isListed = properties?.some((p) => p.siteUrl === selected) ?? false;

  async function sync() {
    setBusy(true); setError("");
    onChoose(selected);
    try { await syncNow(selected); notify(t("Search Console data synced.", "Data Search Console tersinkron.")); onSynced(); }
    catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  async function disconnect() {
    if (!confirm(t("Disconnect Google account? Access is revoked on Google. Previously synced data stays saved.", "Putuskan akun Google? Izin akses dicabut di Google. Data yang sudah disinkronkan tetap tersimpan."))) return;
    setBusy(true); setError("");
    try { setStatus(await api<Status>(ACCOUNT_URL, { method: "DELETE" })); setProperties(null); notify(t("Google account disconnected.", "Akun Google diputus.")); }
    catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  return <div className="gsc">
    <div className="setting-row"><div><strong>Google Search Console</strong><span>{!status ? (error ? t("Unknown status", "Status tidak diketahui") : t("Checking connection…", "Memeriksa koneksi…")) : !status.configured ? t("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server, then restart. See docs/GOOGLE_SETUP.md.", "Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di server, lalu jalankan ulang. Langkahnya ada di docs/GOOGLE_SETUP.md.") : status.connected ? t("Account connected, read-only access.", "Akun terhubung, akses baca saja.") : t("Sign in to grant read-only access.", "Login untuk memberi akses baca saja.")}</span></div>
      {status?.connected ? <button className="button button-secondary" onClick={disconnect} disabled={busy}><Unplug size={14} aria-hidden="true"/> {t("Disconnect", "Putuskan")}</button>
        : status?.configured ? <a className="button button-primary" href={`${ACCOUNT_URL}/start`}><Link2 size={14} aria-hidden="true"/> {t("Connect Google", "Hubungkan Google")}</a>
        : status && <span className="tag">{t("Not configured", "Belum diatur")}</span>}
    </div>
    {error && <p className="gsc-error" role="alert"><AlertTriangle size={14} aria-hidden="true"/>{error}</p>}
    {status?.connected && properties && (site.domain === DEMO_DOMAIN ? <p className="gsc-hint">{t(`${DEMO_DOMAIN} is a sample website. Add your own site under Websites, then return here.`, `${DEMO_DOMAIN} adalah website contoh. Tambahkan website Anda di halaman Website, lalu kembali ke sini.`)}</p>
      : !properties.length ? <p className="gsc-hint">{t("This Google account has no verified Search Console properties yet.", "Akun Google ini belum punya properti terverifikasi di Search Console.")}</p>
      : <div className="gsc-property"><label className="field"><span>{t(`Property for ${site.domain}`, `Properti untuk ${site.domain}`)}</span><select value={isListed ? selected : ""} onChange={(e) => setPicked({ siteId: site.id, property: e.target.value })} disabled={busy}><option value="" disabled>{t("Select property", "Pilih properti")}</option>{properties.map((p) => <option key={p.siteUrl}>{p.siteUrl}</option>)}</select></label><button className="button button-primary" onClick={sync} disabled={busy || !isListed}><RefreshCw size={14} className={busy ? "spin" : undefined} aria-hidden="true"/> {busy ? t("Syncing…", "Menyinkronkan…") : t("Save & sync", "Simpan & sinkronkan")}</button>
        {isListed && !propertyMatches(selected, site.domain) && <p className="gsc-hint">{t(`This property does not match ${site.domain}. Double-check your selection.`, `Properti ini bukan untuk ${site.domain}. Pastikan pilihannya benar.`)}</p>}</div>)}
  </div>;
}
