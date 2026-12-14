"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle, CalendarDays, ChevronDown, Download, ExternalLink, FileText, Gauge, Globe2, Info,
  LayoutDashboard, LogOut, Menu, Pencil, Plus, Search, Settings, Trash2, Upload, X
} from "lucide-react";
import { BrandLockup } from "@/components/brand";
import { SearchConsoleSettings, SearchPerformance } from "@/components/search-console";
import { ChecklistRow, EmptyState, IntegrationRow, Modal, PageHeading, PanelHeading, TaskLink } from "@/components/ui";
import {
  addDays, createSeed, DEMO_DOMAIN, hasKeyword, importKeywords, INTENTS, isCalendarDate, localDate, normalizeDomain,
  parseWorkspace, PRIORITIES, removeSite, STATUSES, uid, type AppData, type Article, type Keyword, type Site
} from "@/lib/workspace";
import { ApiError, fetchWorkspace, messageOf, storeWorkspace, type SavedWorkspace } from "@/lib/api";
import { CONNECT_MESSAGES } from "@/lib/search-console";

type NavKey = "overview" | "sites" | "keywords" | "content" | "calendar" | "audit" | "settings";
type Dialog = { type: "site"; site?: Site } | { type: "article"; article?: Article } | { type: "keyword"; keyword: Keyword };

const navItems: { key: NavKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: "overview", label: "Ringkasan", icon: LayoutDashboard },
  { key: "keywords", label: "Keyword", icon: Search },
  { key: "content", label: "Konten", icon: FileText },
  { key: "calendar", label: "Kalender", icon: CalendarDays },
  { key: "audit", label: "Audit", icon: Gauge },
  { key: "sites", label: "Website", icon: Globe2 },
  { key: "settings", label: "Pengaturan", icon: Settings },
];
// Saved data and CSV files keep the English values; only the screen is translated.
const STATUS_LABELS: Record<Article["status"], string> = { Idea: "Ide", Research: "Riset", Draft: "Draf", Review: "Review", Ready: "Siap terbit", Published: "Terbit" };
const INTENT_LABELS: Record<Keyword["intent"], string> = { Informational: "Informasional", Commercial: "Komersial", Transactional: "Transaksional", Navigational: "Navigasional" };
const PRIORITY_LABELS: Record<Keyword["priority"], string> = { High: "Tinggi", Medium: "Sedang", Low: "Rendah" };

/** The open page lives in the address, so refresh and the back button work. */
function pageFromAddress(): NavKey { return navItems.find((n) => `#${n.key}` === location.hash)?.key ?? "overview"; }
function go(page: NavKey) { location.hash = page; }

function formatDate(date: string) { return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00`)); }
function statusClass(status: Article["status"]) { return `status status-${status.toLowerCase()}`; }

function textOf(form: HTMLFormElement, name: string) { return String(new FormData(form).get(name) ?? "").trim(); }
function showFieldError(form: HTMLFormElement, name: string, message: string) {
  const input = form.elements.namedItem(name) as HTMLInputElement;
  input.setCustomValidity(message);
  input.reportValidity();
  input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
}

export default function Workspace({ initial, canSignOut, demo }: { initial: SavedWorkspace; canSignOut: boolean; demo: boolean }) {
  const [data, setData] = useState<AppData>(initial.data);
  // Set when Google sends the browser back after sign-in.
  const [googleResult] = useState(() => new URLSearchParams(location.search).get("google"));
  const [notice, setNotice] = useState(googleResult ? CONNECT_MESSAGES[googleResult] ?? "Login Google gagal. Detailnya ada di log server." : "");
  const [active, setActive] = useState<NavKey>(() => googleResult ? "settings" : pageFromAddress());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [saveError, setSaveError] = useState("");
  const version = useRef(initial.version);
  const unsaved = useRef<AppData | null>(null); // The newest change the server has not confirmed yet.
  const saving = useRef(Promise.resolve());
  const noticeTimer = useRef<number | undefined>(undefined);
  const csvInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);

  useEffect(() => { if (googleResult) history.replaceState(null, "", "/#settings"); }, [googleResult]);

  useEffect(() => {
    function onHashChange() { setActive(pageFromAddress()); setMobileNav(false); window.scrollTo(0, 0); }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Pick up changes made on another device or tab when the owner comes back to this one.
  useEffect(() => {
    async function refresh() {
      if (demo || document.visibilityState !== "visible" || unsaved.current) return;
      const before = version.current;
      const latest = await fetchWorkspace().catch(() => null);
      if (!latest || latest.version === before || unsaved.current || version.current !== before) return;
      version.current = latest.version;
      setData(latest.data);
    }
    function warn(e: BeforeUnloadEvent) { if (unsaved.current) e.preventDefault(); }
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("beforeunload", warn);
    return () => { document.removeEventListener("visibilitychange", refresh); window.removeEventListener("beforeunload", warn); };
  }, [demo]);

  const currentSite = data.sites.find((s) => s.id === data.activeSiteId) ?? data.sites[0];
  const isDemo = currentSite.domain === DEMO_DOMAIN;
  const keywords = data.keywords.filter((k) => k.siteId === currentSite.id);
  const articles = data.articles.filter((a) => a.siteId === currentSite.id);
  const today = localDate(new Date());
  const count = (status: Article["status"]) => articles.filter((a) => a.status === status).length;
  const isLate = (a: Article) => a.status !== "Published" && a.dueDate < today;
  const byDate = [...articles].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const upcoming = byDate.filter((a) => a.status !== "Published").slice(0, 4);
  const lateCount = articles.filter(isLate).length;
  const tasks: { page: NavKey; title: string; detail: string }[] = [];
  if (!isDemo && !currentSite.gscProperty) tasks.push({ page: "settings", title: "Hubungkan Search Console", detail: "Agar klik dan tayangan asli muncul di sini" });
  if (lateCount) tasks.push({ page: "calendar", title: `${lateCount} artikel lewat tenggat`, detail: "Selesaikan atau ubah tanggalnya" });
  if (count("Review")) tasks.push({ page: "content", title: `${count("Review")} artikel menunggu review`, detail: "Periksa sebelum diterbitkan" });
  if (!keywords.length) tasks.push({ page: "keywords", title: "Tambahkan keyword pertama", detail: "Ketik satu per satu atau impor CSV" });
  if (!articles.length) tasks.push({ page: "content", title: "Catat ide artikel pertama", detail: "Beri judul dan tanggal target" });

  function notify(message: string) {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 4000);
  }
  /** Shows the change at once and stores it after any save still under way. Every save holds the whole workspace, so only the newest is sent. */
  function save(next: AppData, message: string) {
    setData(next);
    if (demo) return notify(message); // Kept in this tab only.
    unsaved.current = next;
    saving.current = saving.current.then(async () => {
      if (unsaved.current !== next) return;
      try {
        version.current = (await storeWorkspace(next, version.current)).version;
        if (unsaved.current === next) unsaved.current = null;
        setSaveError("");
        notify(message);
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "conflict")) return setSaveError(messageOf(error));
        const latest = await fetchWorkspace().catch(() => null);
        if (!latest) return setSaveError("Data sudah diubah di perangkat lain, dan versi terbarunya gagal dimuat.");
        unsaved.current = null;
        version.current = latest.version;
        setData(latest.data);
        setSaveError("");
        notify("Data sudah diubah di perangkat lain. Versi terbaru dimuat; ulangi perubahan terakhir Anda.");
      }
    });
  }
  function submitSite(e: FormEvent<HTMLFormElement>, site?: Site) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = textOf(form, "name");
    const domain = normalizeDomain(textOf(form, "domain"));
    if (!name) return showFieldError(form, "name", "Isi nama website.");
    if (!domain) return showFieldError(form, "domain", "Isi domain yang valid, misalnya contoh.com.");
    if (data.sites.some((s) => s.id !== site?.id && s.domain === domain)) return showFieldError(form, "domain", "Domain ini sudah ada di workspace.");
    setDialog(null);
    if (site) return save({ ...data, sites: data.sites.map((s) => s.id === site.id ? { ...s, name, domain, gscProperty: s.domain === domain ? s.gscProperty : undefined } : s) }, "Website diperbarui.");
    const created: Site = { id: uid("site"), name, domain, createdAt: new Date().toISOString() };
    go("overview");
    save({ ...data, sites: [...data.sites, created], activeSiteId: created.id }, "Website berhasil ditambahkan.");
  }
  function deleteSite(site: Site) {
    const keywordCount = data.keywords.filter((k) => k.siteId === site.id).length;
    const articleCount = data.articles.filter((a) => a.siteId === site.id).length;
    if (confirm(`Hapus ${site.domain} beserta ${keywordCount} keyword dan ${articleCount} artikel? Tindakan ini tidak dapat dibatalkan. Ekspor backup dulu kalau datanya masih diperlukan.`)) save(removeSite(data, site.id), `${site.domain} dihapus.`);
  }
  function chooseProperty(property: string) {
    if (property !== currentSite.gscProperty) save({ ...data, sites: data.sites.map((s) => s.id === currentSite.id ? { ...s, gscProperty: property } : s) }, "Properti Search Console disimpan.");
  }
  function activateSite(site: Site) { save({ ...data, activeSiteId: site.id }, `${site.domain} menjadi website aktif.`); }
  function submitArticle(e: FormEvent<HTMLFormElement>, article?: Article) {
    e.preventDefault();
    const form = e.currentTarget;
    const title = textOf(form, "title");
    const dueDate = textOf(form, "dueDate");
    if (!title) return showFieldError(form, "title", "Isi judul artikel.");
    if (!isCalendarDate(dueDate)) return showFieldError(form, "dueDate", "Isi tanggal yang valid.");
    const fields = { title, keyword: textOf(form, "keyword"), dueDate, updatedAt: new Date().toISOString() };
    setDialog(null);
    if (article) return save({ ...data, articles: data.articles.map((a) => a.id === article.id ? { ...a, ...fields } : a) }, "Artikel diperbarui.");
    go("content");
    save({ ...data, articles: [{ ...fields, id: uid("article"), siteId: currentSite.id, status: "Idea" }, ...data.articles] }, "Ide artikel berhasil disimpan.");
  }
  function submitKeyword(e: FormEvent<HTMLFormElement>, keyword?: Keyword) {
    e.preventDefault();
    const form = e.currentTarget;
    const term = textOf(form, "term");
    if (!term) return showFieldError(form, "term", "Isi keyword.");
    if (hasKeyword(data, currentSite.id, term, keyword?.id)) return showFieldError(form, "term", "Keyword ini sudah ada untuk website ini.");
    const fields = { term, intent: textOf(form, "intent") as Keyword["intent"], cluster: textOf(form, "cluster") || "Uncategorized", priority: textOf(form, "priority") as Keyword["priority"] };
    if (keyword) {
      setDialog(null);
      return save({ ...data, keywords: data.keywords.map((k) => k.id === keyword.id ? { ...k, ...fields } : k) }, "Keyword diperbarui.");
    }
    for (const name of ["term", "cluster"]) (form.elements.namedItem(name) as HTMLInputElement).value = "";
    save({ ...data, keywords: [{ ...fields, id: uid("kw"), siteId: currentSite.id, createdAt: new Date().toISOString() }, ...data.keywords] }, "Keyword berhasil ditambahkan.");
  }
  function updateArticleStatus(id: string, status: Article["status"]) {
    save({ ...data, articles: data.articles.map((a) => a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a) }, "Status artikel diperbarui.");
  }
  function deleteArticle(article: Article) {
    if (confirm(`Hapus artikel "${article.title}"? Tindakan ini tidak dapat dibatalkan.`)) save({ ...data, articles: data.articles.filter((a) => a.id !== article.id) }, "Artikel dihapus.");
  }
  function deleteKeyword(keyword: Keyword) {
    if (confirm(`Hapus keyword "${keyword.term}"? Tindakan ini tidak dapat dibatalkan.`)) save({ ...data, keywords: data.keywords.filter((k) => k.id !== keyword.id) }, "Keyword dihapus.");
  }
  async function importCsv(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    input.value = "";
    const result = importKeywords(data, currentSite.id, text);
    const skipped = result.skipped ? ` ${result.skipped} baris dilewati karena kosong atau duplikat.` : "";
    if (result.added) save(result.data, `${result.added} keyword diimpor.${skipped}`);
    else notify(`Tidak ada keyword baru di file ini.${skipped}`);
  }
  async function restoreBackup(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const restored = parseWorkspace(await file.text());
    input.value = "";
    if (!restored) return notify("File ini bukan backup yang valid. Data Anda tidak diubah.");
    if (confirm(`Ganti seluruh workspace dengan backup ini (${restored.sites.length} website, ${restored.keywords.length} keyword, ${restored.articles.length} artikel)? Data saat ini akan tertimpa.`)) save(restored, "Backup berhasil dipulihkan.");
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `hone-seo-dashboard-backup-${localDate(new Date())}.json`; a.click(); URL.revokeObjectURL(url); notify("Backup JSON berhasil diunduh.");
  }
  function resetDemo() {
    if (confirm("Ganti semua website, keyword, dan artikel dengan data contoh, di semua perangkat? Tindakan ini tidak dapat dibatalkan. Unduh cadangan dulu kalau datanya masih diperlukan.")) save(createSeed(), "Data demo berhasil dipulihkan.");
  }

  const statusTag = (a: Article) => <span className={statusClass(a.status)}>{STATUS_LABELS[a.status]}</span>;
  const dueLabel = (a: Article) => <span className={isLate(a) ? "late" : undefined}>{formatDate(a.dueDate)}{isLate(a) && " · terlambat"}</span>;
  const newArticle = <button className="button button-primary" onClick={() => setDialog({ type: "article" })}><Plus size={16}/> Artikel baru</button>;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-lockup"><BrandLockup/><button className="icon-button mobile-only" onClick={() => setMobileNav(false)} aria-label="Tutup menu"><X size={20}/></button></div>
        <div className="site-switcher">
          <div><span>Website aktif</span><strong>{currentSite.domain}</strong></div>
          <ChevronDown size={16} aria-hidden="true"/>
          <select aria-label="Pilih website aktif" value={currentSite.id} onChange={(e) => { const site = data.sites.find((s) => s.id === e.target.value); if (site) activateSite(site); }}>{data.sites.map((s) => <option key={s.id} value={s.id}>{s.domain}</option>)}</select>
        </div>
        <nav className="side-nav" aria-label="Menu utama">
          {navItems.map(({ key, label, icon: Icon }) => {
            const total = key === "keywords" ? keywords.length : key === "content" ? articles.length : 0;
            return <a key={key} href={`#${key}`} className="nav-link" aria-current={active === key ? "page" : undefined} onClick={() => setMobileNav(false)}><Icon size={18} aria-hidden="true"/><span>{label}</span>{total > 0 && <span className="nav-count">{total}</span>}</a>;
          })}
        </nav>
        <div className="sidebar-bottom"><button className="button button-quiet" onClick={exportData}><Download size={15}/> Unduh cadangan</button>{canSignOut && <form action="/api/auth/logout" method="post"><button className="button button-quiet"><LogOut size={15}/> Keluar</button></form>}</div>
      </aside>
      {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Tutup menu"/>}

      <main className="main-area">
        <div className="mobile-bar"><button className="icon-button" onClick={() => setMobileNav(true)} aria-label="Buka menu" aria-expanded={mobileNav}><Menu size={20}/></button><BrandLockup/></div>
        <div className="page-content">
          {demo && <div className="notice"><Info size={18}/><div><strong>Mode demo</strong><span>Semua data di sini contoh. Perubahan hilang saat halaman dimuat ulang.</span></div><a className="button button-secondary" href="https://github.com/Mas-Hanafi/hone-seo-dashboard">Kode sumber</a></div>}
          {saveError && <div className="notice" role="alert"><AlertTriangle size={18}/><div><strong>Perubahan terakhir belum tersimpan</strong><span>{saveError} Jangan tutup halaman ini dulu.</span></div><button className="button button-secondary" onClick={() => save(data, "Perubahan tersimpan.")}>Simpan lagi</button></div>}
          {active === "overview" && <>
            <PageHeading title={currentSite.domain} subtitle="Performa di Google dan pekerjaan konten berikutnya." action={newArticle}/>
            {isDemo && <div className="notice"><AlertTriangle size={18}/><div><strong>Ini data contoh</strong><span>Angka, keyword, dan artikel di bawah bukan data sungguhan. Tambahkan website Anda untuk melihat data Google Search Console.</span></div><a className="button button-secondary" href="#sites">Tambah website</a></div>}
            <SearchPerformance key={currentSite.id} site={currentSite} notify={notify}>
              <section className="panel side-panel">
                <h2>Perlu dikerjakan</h2>
                {tasks.length ? <div className="task-list">{tasks.map((t) => <TaskLink key={t.title} href={`#${t.page}`} title={t.title} detail={t.detail}/>)}</div> : <p className="quiet">Tidak ada yang mendesak.</p>}
                {upcoming.length > 0 && <><h2>Konten berikutnya</h2><ul className="upcoming-list">{upcoming.map((a) => <li key={a.id}><button onClick={() => setDialog({ type: "article", article: a })}><strong>{a.title}</strong><small>{dueLabel(a)}</small></button>{statusTag(a)}</li>)}</ul></>}
              </section>
            </SearchPerformance>
          </>}

          {active === "sites" && <>
            <PageHeading title="Website" subtitle="Website yang dipantau dari dashboard ini." action={<button className="button button-primary" onClick={() => setDialog({ type: "site" })}><Plus size={16}/> Tambah website</button>}/>
            <section className="panel list">{data.sites.map((site) => <div className="list-row" key={site.id}>
              <div className="list-main"><strong>{site.name}</strong><a href={`https://${site.domain}`} target="_blank" rel="noreferrer">{site.domain} <ExternalLink size={13} aria-hidden="true"/><span className="sr-only"> (tab baru)</span></a></div>
              <span className="list-meta">Ditambahkan {formatDate(localDate(new Date(site.createdAt)))}</span>
              {site.id === currentSite.id ? <span className="tag tag-good">Aktif</span> : <button className="button button-secondary" onClick={() => activateSite(site)}>Jadikan aktif</button>}
              <div className="row-actions"><button className="icon-button" onClick={() => setDialog({ type: "site", site })} title="Ubah website" aria-label={`Ubah ${site.domain}`}><Pencil size={16}/></button><button className="icon-button row-delete" disabled={data.sites.length === 1} onClick={() => deleteSite(site)} title={data.sites.length === 1 ? "Website terakhir tidak bisa dihapus" : "Hapus website"} aria-label={`Hapus ${site.domain}`}><Trash2 size={16}/></button></div>
            </div>)}</section>
            <p className="footnote">Data Search Console disimpan terpisah, dan tetap ada walau website dihapus dari daftar.</p>
          </>}

          {active === "keywords" && <>
            <PageHeading title="Keyword" subtitle={`Keyword yang ditargetkan untuk ${currentSite.domain}.`} action={<><button className="button button-secondary" onClick={() => csvInput.current?.click()}><Upload size={15}/> Impor CSV</button><input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={importCsv}/></>}/>
            <section className="panel"><form className="keyword-form" onSubmit={(e) => submitKeyword(e)}><KeywordFields/><button className="button button-primary" type="submit"><Plus size={16}/> Tambah</button></form></section>
            <section className="panel">{keywords.length ? <div className="table-wrap"><table className="keyword-table"><thead><tr><th>Keyword</th><th>Maksud pencarian</th><th>Topik</th><th>Prioritas</th><th><span className="sr-only">Tindakan</span></th></tr></thead><tbody>{keywords.map((k) => <tr key={k.id}><td><strong>{k.term}</strong></td><td>{INTENT_LABELS[k.intent]}</td><td>{k.cluster === "Uncategorized" ? "Tanpa topik" : k.cluster}</td><td><span className={`priority-${k.priority.toLowerCase()}`}>{PRIORITY_LABELS[k.priority]}</span></td><td><div className="row-actions"><button className="icon-button" onClick={() => setDialog({ type: "keyword", keyword: k })} title="Ubah keyword" aria-label={`Ubah ${k.term}`}><Pencil size={16}/></button><button className="icon-button row-delete" onClick={() => deleteKeyword(k)} title="Hapus keyword" aria-label={`Hapus ${k.term}`}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div> : <EmptyState title="Belum ada keyword" text="Isi formulir di atas, atau impor CSV dengan kolom Keyword, Intent, Cluster, dan Priority."/>}</section>
            <p className="footnote">Prioritas adalah penilaian Anda sendiri, bukan volume pencarian atau tingkat kesulitan; data itu belum terhubung. Saat impor CSV, intent dan priority yang kosong diisi Informasional dan Sedang, jadi periksa lagi setelahnya.</p>
          </>}

          {active === "content" && <>
            <PageHeading title="Konten" subtitle={articles.length ? `${articles.length} artikel · ${count("Review")} menunggu review · ${count("Published")} terbit` : "Ide, draf, dan artikel siap terbit."} action={newArticle}/>
            <section className="panel list">{articles.map((a) => <div className="list-row" key={a.id}>
              <div className="list-main"><strong>{a.title}</strong><span>{a.keyword || "Belum ada keyword utama"}</span></div>
              <span className="list-meta">{dueLabel(a)}</span>
              <select className={`status-select ${statusClass(a.status)}`} value={a.status} onChange={(e) => updateArticleStatus(a.id, e.target.value as Article["status"])} aria-label={`Status ${a.title}`}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select>
              <div className="row-actions"><button className="icon-button" onClick={() => setDialog({ type: "article", article: a })} title="Ubah artikel" aria-label={`Ubah ${a.title}`}><Pencil size={16}/></button><button className="icon-button row-delete" onClick={() => deleteArticle(a)} title="Hapus artikel" aria-label={`Hapus ${a.title}`}><Trash2 size={16}/></button></div>
            </div>)}{!articles.length && <EmptyState title="Belum ada artikel" text="Catat ide artikel beserta tanggal targetnya, lalu ubah statusnya sampai terbit."/>}</section>
          </>}

          {active === "calendar" && <>
            <PageHeading title="Kalender" subtitle="Semua artikel menurut tanggal target." action={newArticle}/>
            <section className="panel list">{byDate.map((a, i) => <div key={a.id}>
              {a.dueDate.slice(0, 7) !== byDate[i - 1]?.dueDate.slice(0, 7) && <h2 className="month">{new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date(`${a.dueDate}T00:00:00`))}</h2>}
              <div className="list-row"><div className="date-block"><strong>{Number(a.dueDate.slice(8))}</strong><span>{new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(new Date(`${a.dueDate}T00:00:00`))}</span></div><div className="list-main"><strong>{a.title}</strong><span>{a.keyword || "Belum ada keyword utama"}</span></div>{isLate(a) && <span className="late">Terlambat</span>}{statusTag(a)}<button className="icon-button" onClick={() => setDialog({ type: "article", article: a })} title="Ubah artikel" aria-label={`Ubah ${a.title}`}><Pencil size={16}/></button></div>
            </div>)}{!articles.length && <EmptyState title="Kalender masih kosong" text="Artikel muncul di sini sesuai tanggal targetnya."/>}</section>
          </>}

          {active === "audit" && <>
            <PageHeading title="Audit" subtitle="Pemeriksaan teknis dan kualitas halaman."/>
            <div className="notice"><AlertTriangle size={18}/><div><strong>Audit otomatis belum tersedia</strong><span>Dashboard ini belum memeriksa website Anda. Bagian di bawah hanya menunjukkan kesiapan dan rencananya.</span></div></div>
            <div className="two-columns">
              <section className="panel"><h2>Kesiapan</h2><ChecklistRow title="Website ditambahkan" detail={isDemo ? "Baru ada website contoh" : currentSite.domain} done={!isDemo}/><ChecklistRow title="Search Console terhubung" detail={currentSite.gscProperty ?? "Belum ada properti"} done={Boolean(currentSite.gscProperty)}/></section>
              <section className="panel"><h2>Yang akan diperiksa</h2><IntegrationRow name="Teknis" detail="Perayapan, indeks, pengalihan, sitemap, robots.txt" state="Belum ada"/><IntegrationRow name="Halaman" detail="Judul, meta, heading, canonical" state="Belum ada"/><IntegrationRow name="Kecepatan" detail="Core Web Vitals" state="Belum ada"/><IntegrationRow name="Kualitas konten" detail="Maksud pencarian, bukti, keaslian" state="Manual"/></section>
            </div>
          </>}

          {active === "settings" && <>
            <PageHeading title="Pengaturan" subtitle="Sumber data dan cadangan."/>
            <div className="two-columns">
              <section className="panel"><PanelHeading title="Sumber data" note={`Untuk ${currentSite.domain}`}/>{demo ? <IntegrationRow name="Google Search Console" detail="Tersambung di versi yang Anda pasang sendiri" state="Tidak di demo"/> : <SearchConsoleSettings site={currentSite} notify={notify} onChoose={chooseProperty} onSynced={() => go("overview")}/>}<IntegrationRow name="Google Analytics 4" detail="Sesi, interaksi, halaman masuk" state="Direncanakan"/><IntegrationRow name="Bing Webmaster Tools" detail="Performa pencarian dan backlink" state="Direncanakan"/><IntegrationRow name="Penyedia AI" detail="Bantuan brief dan penulisan" state="Direncanakan"/></section>
              <section className="panel"><PanelHeading title="Data & cadangan" note="Website, keyword, dan artikel. Tidak termasuk data Search Console."/>
                <div className="setting-row"><div><strong>Unduh cadangan</strong><span>Semua data dalam satu file JSON.</span></div><button className="button button-secondary" onClick={exportData}><Download size={15}/> Unduh</button></div>
                <div className="setting-row"><div><strong>Pulihkan cadangan</strong><span>Mengganti semua data dengan isi file.</span></div><button className="button button-secondary" onClick={() => backupInput.current?.click()}><Upload size={15}/> Pulihkan</button><input ref={backupInput} type="file" accept=".json,application/json" hidden onChange={restoreBackup}/></div>
                <div className="setting-row"><div><strong>Kembali ke data contoh</strong><span>Menghapus semua website, keyword, dan artikel.</span></div><button className="button button-danger" onClick={resetDemo}><Trash2 size={15}/> Reset</button></div>
              </section>
            </div>
            <p className="footnote">Jangan menaruh API key atau client secret di kode maupun repository publik. Simpan di .env.local atau pengaturan Vercel.</p>
          </>}
        </div>
      </main>

      {dialog?.type === "site" && <Modal title={dialog.site ? "Ubah website" : "Tambah website"} subtitle="Domain yang ingin dipantau." onClose={() => setDialog(null)}><form className="modal-form" onSubmit={(e) => submitSite(e, dialog.site)}><label className="field"><span>Nama website</span><input name="name" defaultValue={dialog.site?.name} placeholder="Blog saya" maxLength={120} required/></label><label className="field"><span>Domain</span><input name="domain" defaultValue={dialog.site?.domain} placeholder="contoh.com" required/></label><DialogActions label={dialog.site ? "Simpan" : "Tambah website"} onCancel={() => setDialog(null)}/></form></Modal>}
      {dialog?.type === "article" && <Modal title={dialog.article ? "Ubah artikel" : "Artikel baru"} subtitle={currentSite.domain} onClose={() => setDialog(null)}><form className="modal-form" onSubmit={(e) => submitArticle(e, dialog.article)}><label className="field"><span>Judul</span><input name="title" defaultValue={dialog.article?.title} placeholder="Judul sementara" required/></label><label className="field"><span>Keyword utama (opsional)</span><input name="keyword" defaultValue={dialog.article?.keyword}/></label><label className="field"><span>Tanggal target</span><input type="date" name="dueDate" defaultValue={dialog.article?.dueDate ?? addDays(7)} max="9999-12-31" required/></label><DialogActions label={dialog.article ? "Simpan" : "Simpan ide"} onCancel={() => setDialog(null)}/></form></Modal>}
      {dialog?.type === "keyword" && <Modal title="Ubah keyword" subtitle={currentSite.domain} onClose={() => setDialog(null)}><form className="modal-form" onSubmit={(e) => submitKeyword(e, dialog.keyword)}><KeywordFields keyword={dialog.keyword}/><DialogActions label="Simpan" onCancel={() => setDialog(null)}/></form></Modal>}
      <div role="status">{notice && <div className="toast"><Info size={17}/>{notice}</div>}</div>
    </div>
  );
}

function KeywordFields({ keyword }: { keyword?: Keyword }) {
  return <><label className="field"><span>Keyword</span><input name="term" defaultValue={keyword?.term} placeholder="mis. wisata pantai gunungkidul" required/></label><label className="field"><span>Maksud pencarian</span><select name="intent" defaultValue={keyword?.intent ?? "Informational"}>{INTENTS.map((i) => <option key={i} value={i}>{INTENT_LABELS[i]}</option>)}</select></label><label className="field"><span>Topik</span><input name="cluster" defaultValue={keyword?.cluster} placeholder="mis. Wisata pantai"/></label><label className="field"><span>Prioritas</span><select name="priority" defaultValue={keyword?.priority ?? "Medium"}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</select></label></>;
}
function DialogActions({ label, onCancel }: { label: string; onCancel: () => void }) {
  return <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onCancel}>Batal</button><button type="submit" className="button button-primary">{label}</button></div>;
}
