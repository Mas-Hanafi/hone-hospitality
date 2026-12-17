"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, FileSpreadsheet, Play, RefreshCw, ShieldAlert } from "lucide-react";
import { ChecklistRow, EmptyState, PanelHeading } from "@/components/ui";
import { fetchAuditRuns, messageOf, runSiteAudit } from "@/lib/api";
import { compareAuditRuns, exportAuditCsv, type AuditRun, type AuditSeverity } from "@/lib/audit";
import { DEMO_DOMAIN, type Site } from "@/lib/workspace";

const SEVERITY_LABELS: Record<AuditSeverity, string> = { high: "Tinggi", medium: "Sedang", low: "Rendah" };
type AuditTab = "issues" | "pages" | "history";

function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

function shortPath(url: string) {
  try {
    const parsed = new URL(url);
    return decodeURI(parsed.pathname + parsed.search) || "/";
  } catch { return url; }
}

export function SeoAuditPanel({ site, demo, notify }: { site: Site; demo: boolean; notify: (message: string) => void }) {
  const isDemoSite = demo || site.domain === DEMO_DOMAIN;
  const [runs, setRuns] = useState<AuditRun[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isDemoSite);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [maxPages, setMaxPages] = useState(10);
  const [startPath, setStartPath] = useState("/");
  const [tab, setTab] = useState<AuditTab>("issues");
  const [severityFilter, setSeverityFilter] = useState<"all" | AuditSeverity>("all");

  useEffect(() => {
    if (isDemoSite) return;
    let cancelled = false;
    fetchAuditRuns(site.id)
      .then((res) => { if (!cancelled) { setRuns(res.runs); setSelectedId(res.runs[0]?.id ?? null); } })
      .catch((e) => { if (!cancelled) setError(messageOf(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [site.id, isDemoSite]);

  async function startCrawl(e: FormEvent) {
    e.preventDefault();
    if (isDemoSite) return notify("Tambahkan website milik Anda dulu di halaman Website untuk menjalankan audit teknis.");
    setRunning(true);
    setError("");
    try {
      const res = await runSiteAudit({ siteId: site.id, maxPages, startPath: startPath.trim() || "/" });
      setRuns(res.runs);
      setSelectedId(res.run.id);
      setTab("issues");
      notify(`Audit selesai: ${res.run.pagesCrawled} halaman dirayapi, ${res.run.issues.length} temuan dicatat.`);
    } catch (err) {
      const msg = messageOf(err);
      setError(msg);
      notify(msg);
    } finally {
      setRunning(false);
    }
  }

  const activeIndex = selectedId ? runs.findIndex((r) => r.id === selectedId) : 0;
  const currentRun = runs[activeIndex >= 0 ? activeIndex : 0] ?? null;
  const previousRun = currentRun && activeIndex >= 0 ? runs[activeIndex + 1] ?? null : null;
  const comparison = currentRun && previousRun ? compareAuditRuns(currentRun, previousRun) : null;

  const highCount = currentRun?.issues.filter((i) => i.severity === "high").length ?? 0;
  const mediumCount = currentRun?.issues.filter((i) => i.severity === "medium").length ?? 0;
  const lowCount = currentRun?.issues.filter((i) => i.severity === "low").length ?? 0;
  const filteredIssues = currentRun
    ? (severityFilter === "all" ? currentRun.issues : currentRun.issues.filter((i) => i.severity === severityFilter))
    : [];

  function downloadCsv() {
    if (!currentRun) return;
    const { filename, csv } = exportAuditCsv(currentRun);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
    notify(`Temuan audit diekspor ke ${filename}.`);
  }

  function downloadJson() {
    if (!currentRun) return;
    const filename = `seo-audit-${currentRun.domain}-${currentRun.finishedAt.slice(0, 10)}.json`;
    const blob = new Blob([JSON.stringify(currentRun, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
    notify(`Data audit lengkap diekspor ke ${filename}.`);
  }

  return <>
    {isDemoSite && (
      <div className="notice">
        <AlertTriangle size={18} aria-hidden="true"/>
        <div>
          <strong>Audit teknis hanya untuk website milik Anda</strong>
          <span>Crawler menolak example.com dan tidak aktif di mode demo. Tambahkan website Anda di halaman Website untuk mulai merayapi.</span>
        </div>
        {!demo && <a className="button button-secondary" href="#sites">Tambah website</a>}
      </div>
    )}

    <div className="two-columns">
      <section className="panel">
        <PanelHeading title="Jalankan crawler read-only" note={`Memeriksa robots.txt, sitemap, status HTTP, title, meta, H1, canonical, link, dan alt gambar di ${site.domain}.`}/>
        <form className="audit-form" onSubmit={startCrawl}>
          <label className="field">
            <span>Path awal</span>
            <input value={startPath} onChange={(e) => setStartPath(e.target.value)} placeholder="/" disabled={isDemoSite || running}/>
          </label>
          <label className="field">
            <span>Batas halaman</span>
            <select value={maxPages} onChange={(e) => setMaxPages(Number(e.target.value))} disabled={isDemoSite || running}>
              <option value={5}>5 halaman (cepat)</option>
              <option value={10}>10 halaman (standar)</option>
              <option value={15}>15 halaman</option>
              <option value={25}>25 halaman (maksimal)</option>
            </select>
          </label>
          <button type="submit" className="button button-primary" disabled={isDemoSite || running}>
            {running ? <><RefreshCw size={15} className="spin" aria-hidden="true"/> Merayapi…</> : <><Play size={15} aria-hidden="true"/> Jalankan audit</>}
          </button>
        </form>
        {error && <p className="gsc-error" role="alert" style={{ marginTop: 12, marginBottom: 0 }}><AlertTriangle size={15} aria-hidden="true"/>{error}</p>}
        <p className="footnote" style={{ marginTop: 12 }}>
          Pengamanan: read-only, patuh <code>robots.txt</code>, jeda minimal 500 ms antar halaman, memblokir IP privat/lokal (SSRF), dan memvalidasi redirect tetap di domain Anda.
        </p>
      </section>

      <section className="panel">
        <PanelHeading title="Kesiapan audit" note="Pastikan website Anda sudah terdaftar dan dapat diakses publik."/>
        <ChecklistRow title="Website milik sendiri ditambahkan" detail={site.domain === DEMO_DOMAIN ? "Baru ada website contoh" : site.domain} done={site.domain !== DEMO_DOMAIN}/>
        <ChecklistRow title="Search Console terhubung" detail={site.gscProperty ?? "Opsional, tapi membantu rekonsiliasi"} done={Boolean(site.gscProperty)}/>
        <ChecklistRow title="Riwayat audit tersimpan" detail={runs.length ? `${runs.length} run tersimpan · terakhir ${formatDateTime(runs[0].finishedAt)}` : "Belum pernah diaudit"} done={runs.length > 0}/>
      </section>
    </div>

    {loading && <section className="panel" style={{ marginTop: 16 }}><EmptyState title="Memuat riwayat audit…" text={site.domain}/></section>}

    {!loading && currentRun && <>
      <div className="report-bar" style={{ marginTop: 20 }}>
        <p>
          <strong>Run {formatDateTime(currentRun.finishedAt)}</strong> · robots.txt: {currentRun.robotsStatus} · Sitemap: {currentRun.sitemapFound ? `ditemukan (${currentRun.sitemapUrlsCount} URL sampel)` : "tidak ditemukan"} · jeda {currentRun.delayMs} ms
        </p>
        <div className="heading-actions">
          <button type="button" className="button button-secondary" onClick={downloadCsv}><FileSpreadsheet size={15} aria-hidden="true"/> Ekspor CSV</button>
          <button type="button" className="button button-secondary" onClick={downloadJson}><Download size={15} aria-hidden="true"/> Ekspor JSON</button>
        </div>
      </div>

      <dl className="panel kpi-strip">
        <div className="kpi"><dt>Halaman dirayapi</dt><dd><span className="kpi-value">{currentRun.pagesCrawled}</span><span className="muted-text">/ maks {currentRun.maxPages}</span></dd></div>
        <div className="kpi"><dt>Prioritas Tinggi</dt><dd><span className={`kpi-value ${highCount > 0 ? "bad" : "good"}`}>{highCount}</span></dd></div>
        <div className="kpi"><dt>Prioritas Sedang</dt><dd><span className="kpi-value">{mediumCount}</span></dd></div>
        <div className="kpi"><dt>Prioritas Rendah</dt><dd><span className="kpi-value">{lowCount}</span></dd></div>
      </dl>

      {comparison && (
        <section className="panel" style={{ marginBottom: 16 }}>
          <PanelHeading
            title="Perbandingan dengan audit sebelumnya"
            note={`Dibandingkan dengan run ${formatDateTime(comparison.previousFinishedAt)} (selisih halaman: ${comparison.pagesDelta >= 0 ? `+${comparison.pagesDelta}` : comparison.pagesDelta}).`}
          />
          <div className="chip-list" style={{ marginTop: 12 }}>
            <span className={`tag ${comparison.newIssues.length > 0 ? "status-review" : "tag-good"}`}>+{comparison.newIssues.length} temuan baru</span>
            <span className="tag tag-good">-{comparison.resolvedIssues.length} terselesaikan</span>
            <span className="tag">{comparison.persistedCount} masih ada</span>
          </div>
          {(comparison.newIssues.length > 0 || comparison.resolvedIssues.length > 0) && (
            <div className="two-columns" style={{ marginTop: 14 }}>
              <div>
                <h3 className="diff-heading">Temuan baru</h3>
                {comparison.newIssues.length ? (
                  <ul className="diff-list">
                    {comparison.newIssues.slice(0, 8).map((i, idx) => <li key={idx}><strong>{i.title}</strong> — <code>{shortPath(i.url)}</code></li>)}
                  </ul>
                ) : <p className="quiet">Tidak ada temuan baru.</p>}
              </div>
              <div>
                <h3 className="diff-heading">Sudah terselesaikan</h3>
                {comparison.resolvedIssues.length ? (
                  <ul className="diff-list">
                    {comparison.resolvedIssues.slice(0, 8).map((i, idx) => <li key={idx}><strong>{i.title}</strong> — <code>{shortPath(i.url)}</code></li>)}
                  </ul>
                ) : <p className="quiet">Belum ada temuan lama yang hilang.</p>}
              </div>
            </div>
          )}
        </section>
      )}

      <div className="subtab-bar">
        <div className="segmented" role="tablist" aria-label="Hasil audit">
          <button type="button" role="tab" aria-selected={tab === "issues"} onClick={() => setTab("issues")}>Temuan ({currentRun.issues.length})</button>
          <button type="button" role="tab" aria-selected={tab === "pages"} onClick={() => setTab("pages")}>Halaman ({currentRun.pages.length})</button>
          <button type="button" role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>Riwayat ({runs.length})</button>
        </div>
        {tab === "issues" && (
          <div className="segmented" role="group" aria-label="Filter keparahan">
            <button type="button" aria-pressed={severityFilter === "all"} onClick={() => setSeverityFilter("all")}>Semua</button>
            <button type="button" aria-pressed={severityFilter === "high"} onClick={() => setSeverityFilter("high")}>Tinggi ({highCount})</button>
            <button type="button" aria-pressed={severityFilter === "medium"} onClick={() => setSeverityFilter("medium")}>Sedang ({mediumCount})</button>
            <button type="button" aria-pressed={severityFilter === "low"} onClick={() => setSeverityFilter("low")}>Rendah ({lowCount})</button>
          </div>
        )}
      </div>

      {tab === "issues" && (
        <section className="panel list">
          {filteredIssues.length ? filteredIssues.map((issue, idx) => (
            <div className="issue-row" key={`${issue.url}-${issue.code}-${idx}`}>
              <div className="issue-head">
                <span className={`tag severity-${issue.severity}`}>
                  {issue.severity === "high" ? <ShieldAlert size={13} aria-hidden="true"/> : null} {SEVERITY_LABELS[issue.severity]}
                </span>
                <strong>{issue.title}</strong>
                <a href={issue.url} target="_blank" rel="noreferrer" className="issue-url">
                  {shortPath(issue.url)} <ExternalLink size={12} aria-hidden="true"/>
                </a>
              </div>
              <p className="issue-evidence"><strong>Bukti:</strong> {issue.evidence}</p>
              <p className="issue-rec"><strong>Saran perbaikan:</strong> {issue.recommendation}</p>
            </div>
          )) : (
            <EmptyState title="Tidak ada temuan pada filter ini" text={currentRun.issues.length ? "Pilih tingkat keparahan lain untuk melihat temuan lainnya." : "Tidak ada masalah teknis yang terdeteksi pada halaman yang dirayapi."}>
              {!currentRun.issues.length && <CheckCircle2 size={24} className="good" aria-hidden="true"/>}
            </EmptyState>
          )}
        </section>
      )}

      {tab === "pages" && (
        <section className="panel">
          <div className="table-wrap">
            <table className="audit-pages-table">
              <thead>
                <tr>
                  <th>URL</th>
                  <th className="num">HTTP</th>
                  <th>Title</th>
                  <th className="num">H1</th>
                  <th>Canonical</th>
                  <th>Robots</th>
                  <th className="num">Link Int.</th>
                  <th className="num">Alt Kosong</th>
                </tr>
              </thead>
              <tbody>
                {currentRun.pages.map((p) => (
                  <tr key={p.url}>
                    <td title={p.finalUrl}><a href={p.finalUrl} target="_blank" rel="noreferrer">{shortPath(p.finalUrl)}</a></td>
                    <td className="num"><span className={p.status && p.status < 400 ? "good" : "bad"}>{p.status ?? "ERR"}</span></td>
                    <td title={p.title}>{p.title ? p.title.slice(0, 50) : <span className="bad">Kosong</span>}</td>
                    <td className="num">{p.h1.length}</td>
                    <td title={p.canonical}>{p.canonical ? shortPath(p.canonical) : <span className="muted-text">–</span>}</td>
                    <td>{p.metaRobots || p.xRobotsTag || <span className="muted-text">–</span>}</td>
                    <td className="num">{p.internalLinks}</td>
                    <td className="num"><span className={p.imagesMissingAlt > 0 ? "bad" : undefined}>{p.imagesMissingAlt}/{p.imagesTotal}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "history" && (
        <section className="panel list">
          {runs.map((run) => (
            <div className={`list-row ${run.id === currentRun.id ? "version-selected" : ""}`} key={run.id}>
              <div className="list-main">
                <strong>{formatDateTime(run.finishedAt)}</strong>
                <span>{run.pagesCrawled} halaman dirayapi · {run.issues.length} temuan · robots.txt: {run.robotsStatus}</span>
              </div>
              {run.id === currentRun.id ? (
                <span className="tag tag-good">Ditampilkan</span>
              ) : (
                <button type="button" className="button button-secondary button-compact" onClick={() => { setSelectedId(run.id); setTab("issues"); }}>Buka</button>
              )}
            </div>
          ))}
        </section>
      )}
    </>}
  </>;
}
