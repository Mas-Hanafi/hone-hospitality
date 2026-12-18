"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle, BookOpen, Bot, Building2, CalendarCheck, CalendarDays, ChevronDown, Download, ExternalLink, FileText, Gauge, Globe2, Info,
  LayoutDashboard, Link2, LogOut, Megaphone, Menu, Pencil, Plus, Search, Settings, Sparkles, Trash2, Upload, Users, X
} from "lucide-react";
import { BrandLockup } from "@/components/brand";
import { AiProviderSettings, ContentStudio } from "@/components/content-studio";
import { BillingPanel } from "@/components/billing-panel";
import { CampaignsPanel } from "@/components/campaigns";
import { ConciergeAiPanel } from "@/components/concierge-ai";
import { DirectBookingPanel } from "@/components/direct-booking";
import { GuestCrmPanel } from "@/components/guest-crm";
import { HospitalitySeoPanel } from "@/components/hospitality-seo";
import { TenantSwitcher } from "@/components/tenant-switcher";
import { BingSettingsRow, Ga4SettingsRow, IntegrationsHub } from "@/components/integrations";
import { KeywordIntelligence } from "@/components/keyword-intelligence";
import { SearchConsoleSettings, SearchPerformance } from "@/components/search-console";
import { SeoAuditPanel } from "@/components/seo-audit";
import { EmptyState, IntegrationRow, Modal, PageHeading, PanelHeading, TaskLink } from "@/components/ui";
import { VisibilityWeeklyCenter } from "@/components/visibility-weekly";
import { buildTemplateBrief } from "@/lib/content";
import { INTENT_LABELS, PRIORITY_LABELS, STATUS_LABELS, useLocale } from "@/lib/i18n";
import {
  addDays, createSeed, DEMO_DOMAIN, hasKeyword, importKeywords, INTENTS, isCalendarDate, localDate, normalizeDomain,
  normalizeTargetUrl, parseWorkspace, PRIORITIES, removeSite, slugify, STATUSES, uid, type AppData, type Article, type Keyword, type Site
} from "@/lib/workspace";
import { ApiError, fetchWorkspace, messageOf, storeWorkspace, type SavedWorkspace } from "@/lib/api";
import { CONNECT_MESSAGES } from "@/lib/search-console";

type NavKey = "overview" | "hospitality" | "concierge" | "booking" | "crm" | "campaigns" | "sites" | "keywords" | "content" | "calendar" | "audit" | "integrations" | "weekly" | "settings";
type Dialog = { type: "site"; site?: Site } | { type: "article"; article?: Article } | { type: "keyword"; keyword: Keyword };

const navKeys: { key: NavKey; en: string; id: string; icon: typeof LayoutDashboard }[] = [
  { key: "overview", en: "Overview", id: "Ringkasan", icon: LayoutDashboard },
  { key: "hospitality", en: "Hospitality SEO", id: "Hospitality SEO", icon: Building2 },
  { key: "concierge", en: "Concierge AI", id: "Concierge AI", icon: Bot },
  { key: "booking", en: "Direct Booking", id: "Direct Booking", icon: CalendarCheck },
  { key: "crm", en: "Guest CRM", id: "Guest CRM", icon: Users },
  { key: "campaigns", en: "Campaigns", id: "Kampanye", icon: Megaphone },
  { key: "keywords", en: "Keywords", id: "Keyword", icon: Search },
  { key: "content", en: "Content", id: "Konten", icon: FileText },
  { key: "calendar", en: "Calendar", id: "Kalender", icon: CalendarDays },
  { key: "audit", en: "Audit", id: "Audit", icon: Gauge },
  { key: "integrations", en: "Data & Links", id: "Data & Link", icon: Link2 },
  { key: "weekly", en: "AI & Weekly", id: "AI & Mingguan", icon: Sparkles },
  { key: "sites", en: "Websites", id: "Website", icon: Globe2 },
  { key: "settings", en: "Settings", id: "Pengaturan", icon: Settings },
];

/** The open page lives in the address, so refresh and the back button work. */
function pageFromAddress(): NavKey { return navKeys.find((n) => `#${n.key}` === location.hash)?.key ?? "overview"; }
function go(page: NavKey) { location.hash = page; }
function statusClass(status: Article["status"]) { return `status status-${status.toLowerCase()}`; }

function textOf(form: HTMLFormElement, name: string) { return String(new FormData(form).get(name) ?? "").trim(); }
function showFieldError(form: HTMLFormElement, name: string, message: string) {
  const input = form.elements.namedItem(name) as HTMLInputElement;
  input.setCustomValidity(message);
  input.reportValidity();
  input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
}

export default function Workspace({ initial, canSignOut, demo }: { initial: SavedWorkspace; canSignOut: boolean; demo: boolean }) {
  const { locale, intlLocale, setLocale, t } = useLocale();
  const statusLabels = STATUS_LABELS[locale];
  const [data, setData] = useState<AppData>(initial.data);
  const [googleResult] = useState(() => new URLSearchParams(location.search).get("google"));
  const [notice, setNotice] = useState(googleResult ? CONNECT_MESSAGES[googleResult] ?? t("Google sign-in failed. Check server logs for details.", "Login Google gagal. Detailnya ada di log server.") : "");
  const [active, setActive] = useState<NavKey>(() => googleResult ? "settings" : pageFromAddress());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [openArticleId, setOpenArticleId] = useState<string | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [saveError, setSaveError] = useState("");
  const version = useRef(initial.version);
  const unsaved = useRef<AppData | null>(null);
  const saving = useRef(Promise.resolve());
  const noticeTimer = useRef<number | undefined>(undefined);
  const csvInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);

  const formatDate = (date: string) => new Intl.DateTimeFormat(intlLocale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00`));

  useEffect(() => { if (googleResult) history.replaceState(null, "", "/#settings"); }, [googleResult]);

  useEffect(() => {
    function onHashChange() { setActive(pageFromAddress()); setMobileNav(false); window.scrollTo(0, 0); }
    function onKeyDown(e: KeyboardEvent) { if (e.key === "Escape" && mobileNav) setMobileNav(false); }
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("hashchange", onHashChange); window.removeEventListener("keydown", onKeyDown); };
  }, [mobileNav]);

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
  if (!isDemo && !currentSite.gscProperty) tasks.push({ page: "settings", title: t("Connect Search Console", "Hubungkan Search Console"), detail: t("Show real clicks and impressions here", "Agar klik dan tayangan asli muncul di sini") });
  if (lateCount) tasks.push({ page: "calendar", title: t(`${lateCount} overdue article${lateCount > 1 ? "s" : ""}`, `${lateCount} artikel lewat tenggat`), detail: t("Finish or reschedule the due date", "Selesaikan atau ubah tanggalnya") });
  if (count("Review")) tasks.push({ page: "content", title: t(`${count("Review")} article${count("Review") > 1 ? "s" : ""} awaiting review`, `${count("Review")} artikel menunggu review`), detail: t("Review before publishing", "Periksa sebelum diterbitkan") });
  if (!keywords.length) tasks.push({ page: "keywords", title: t("Add your first keyword", "Tambahkan keyword pertama"), detail: t("Enter one by one or import a CSV", "Ketik satu per satu atau impor CSV") });
  if (!articles.length) tasks.push({ page: "content", title: t("Create your first article idea", "Catat ide artikel pertama"), detail: t("Add a working title and target date", "Beri judul dan tanggal target") });

  function notify(message: string) {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 4000);
  }
  function save(next: AppData, message: string) {
    setData(next);
    if (demo) return notify(message);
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
        if (!latest) return setSaveError(t("Data changed on another device and the latest version could not be loaded.", "Data sudah diubah di perangkat lain, dan versi terbarunya gagal dimuat."));
        unsaved.current = null;
        version.current = latest.version;
        setData(latest.data);
        setSaveError("");
        notify(t("Data was updated on another device. Latest version loaded; please repeat your last change.", "Data sudah diubah di perangkat lain. Versi terbaru dimuat; ulangi perubahan terakhir Anda."));
      }
    });
  }
  function submitSite(e: FormEvent<HTMLFormElement>, site?: Site) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = textOf(form, "name");
    const domain = normalizeDomain(textOf(form, "domain"));
    if (!name) return showFieldError(form, "name", t("Enter a website name.", "Isi nama website."));
    if (!domain) return showFieldError(form, "domain", t("Enter a valid domain, e.g. example.org.", "Isi domain yang valid, misalnya contoh.com."));
    if (data.sites.some((s) => s.id !== site?.id && s.domain === domain)) return showFieldError(form, "domain", t("This domain is already in your workspace.", "Domain ini sudah ada di workspace."));
    setDialog(null);
    if (site) return save({ ...data, sites: data.sites.map((s) => s.id === site.id ? { ...s, name, domain, gscProperty: s.domain === domain ? s.gscProperty : undefined } : s) }, t("Website updated.", "Website diperbarui."));
    const created: Site = { id: uid("site"), name, domain, createdAt: new Date().toISOString() };
    go("overview");
    save({ ...data, sites: [...data.sites, created], activeSiteId: created.id }, t("Website added.", "Website berhasil ditambahkan."));
  }
  function deleteSite(site: Site) {
    const keywordCount = data.keywords.filter((k) => k.siteId === site.id).length;
    const articleCount = data.articles.filter((a) => a.siteId === site.id).length;
    if (confirm(t(`Delete ${site.domain} along with ${keywordCount} keywords and ${articleCount} articles? This cannot be undone. Export a backup first if you still need the data.`, `Hapus ${site.domain} beserta ${keywordCount} keyword dan ${articleCount} artikel? Tindakan ini tidak dapat dibatalkan. Ekspor backup dulu kalau datanya masih diperlukan.`))) {
      save(removeSite(data, site.id), t(`${site.domain} deleted.`, `${site.domain} dihapus.`));
    }
  }
  function chooseProperty(property: string) {
    if (property !== currentSite.gscProperty) save({ ...data, sites: data.sites.map((s) => s.id === currentSite.id ? { ...s, gscProperty: property } : s) }, t("Search Console property saved.", "Properti Search Console disimpan."));
  }
  function chooseGa4Property(ga4PropertyId: string) {
    if (ga4PropertyId !== currentSite.ga4PropertyId) save({ ...data, sites: data.sites.map((s) => s.id === currentSite.id ? { ...s, ga4PropertyId } : s) }, t("GA4 property saved.", "Properti GA4 disimpan."));
  }
  function chooseBingSite(bingSiteUrl: string) {
    if (bingSiteUrl !== currentSite.bingSiteUrl) save({ ...data, sites: data.sites.map((s) => s.id === currentSite.id ? { ...s, bingSiteUrl } : s) }, t("Bing site URL saved.", "URL situs Bing disimpan."));
  }
  function activateSite(site: Site) { setOpenArticleId(null); save({ ...data, activeSiteId: site.id }, t(`${site.domain} is now active.`, `${site.domain} menjadi website aktif.`)); }
  function submitArticle(e: FormEvent<HTMLFormElement>, article?: Article) {
    e.preventDefault();
    const form = e.currentTarget;
    const title = textOf(form, "title");
    const dueDate = textOf(form, "dueDate");
    const targetUrl = normalizeTargetUrl(textOf(form, "targetUrl"));
    if (!title) return showFieldError(form, "title", t("Enter an article title.", "Isi judul artikel."));
    if (!isCalendarDate(dueDate)) return showFieldError(form, "dueDate", t("Enter a valid date.", "Isi tanggal yang valid."));
    if (targetUrl === null) return showFieldError(form, "targetUrl", t("Use a path like /article-slug or an https:// URL.", "Gunakan path seperti /judul-artikel atau URL https://."));
    const fields = { title, slug: article?.slug || slugify(title), targetUrl: targetUrl || undefined, keyword: textOf(form, "keyword"), dueDate, updatedAt: new Date().toISOString() };
    setDialog(null);
    if (article) return save({ ...data, articles: data.articles.map((a) => a.id === article.id ? { ...a, ...fields } : a) }, t("Article updated.", "Artikel diperbarui."));
    const created: Article = { ...fields, id: uid("article"), siteId: currentSite.id, status: "Idea" };
    go("content");
    save({ ...data, articles: [created, ...data.articles] }, t("Article idea saved.", "Ide artikel berhasil disimpan."));
  }
  function saveArticle(updated: Article, message: string) {
    save({ ...data, articles: data.articles.map((a) => a.id === updated.id ? updated : a) }, message);
  }
  function openArticleInStudio(article: Article) {
    setOpenArticleId(article.id);
    if (active !== "content") go("content");
  }
  function createArticleFromKeyword(seed: { title: string; keyword: string; intent: Keyword["intent"]; cluster: string; targetUrl?: string }) {
    const now = new Date().toISOString();
    const slug = slugify(seed.title);
    const brief = buildTemplateBrief({
      title: seed.title,
      keyword: seed.keyword,
      intent: seed.intent,
      cluster: seed.cluster,
      siteKeywords: keywords,
      siteArticles: articles,
    });
    const created: Article = {
      id: uid("article"),
      siteId: currentSite.id,
      title: seed.title,
      slug,
      targetUrl: seed.targetUrl || `/${slug}`,
      keyword: seed.keyword,
      status: "Research",
      dueDate: addDays(7),
      updatedAt: now,
      brief,
    };
    setOpenArticleId(created.id);
    go("content");
    save({ ...data, articles: [created, ...data.articles] }, t("Article and template brief created in Content Studio.", "Artikel & brief template dibuat. Siap diedit di Content Studio."));
  }
  function applyClusterUpdates(updates: { keywordId: string; cluster: string }[]) {
    const map = new Map(updates.map((u) => [u.keywordId, u.cluster]));
    save({ ...data, keywords: data.keywords.map((k) => map.has(k.id) ? { ...k, cluster: map.get(k.id)! } : k) }, t(`Clustered ${updates.length} keywords.`, `${updates.length} keyword berhasil dikelompokkan.`));
  }
  function submitKeyword(e: FormEvent<HTMLFormElement>, keyword?: Keyword) {
    e.preventDefault();
    const form = e.currentTarget;
    const term = textOf(form, "term");
    const targetUrl = normalizeTargetUrl(textOf(form, "targetUrl"));
    if (!term) return showFieldError(form, "term", t("Enter a keyword.", "Isi keyword."));
    if (hasKeyword(data, currentSite.id, term, keyword?.id)) return showFieldError(form, "term", t("This keyword already exists for this website.", "Keyword ini sudah ada untuk website ini."));
    if (targetUrl === null) return showFieldError(form, "targetUrl", t("Use a path like /beach-guide or an https:// URL.", "Gunakan path seperti /panduan-pantai atau URL https://."));
    const fields = {
      term,
      intent: textOf(form, "intent") as Keyword["intent"],
      cluster: textOf(form, "cluster") || "Uncategorized",
      priority: textOf(form, "priority") as Keyword["priority"],
      ...(targetUrl ? { targetUrl } : { targetUrl: undefined }),
    };
    if (keyword) {
      setDialog(null);
      return save({ ...data, keywords: data.keywords.map((k) => k.id === keyword.id ? { ...k, ...fields } : k) }, t("Keyword updated.", "Keyword diperbarui."));
    }
    for (const name of ["term", "cluster", "targetUrl"]) {
      const el = form.elements.namedItem(name) as HTMLInputElement | null;
      if (el) el.value = "";
    }
    save({ ...data, keywords: [{ ...fields, id: uid("kw"), siteId: currentSite.id, createdAt: new Date().toISOString() }, ...data.keywords] }, t("Keyword added.", "Keyword berhasil ditambahkan."));
  }
  function updateArticleStatus(id: string, status: Article["status"]) {
    save({ ...data, articles: data.articles.map((a) => a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a) }, t("Article status updated.", "Status artikel diperbarui."));
  }
  function deleteArticle(article: Article) {
    if (confirm(t(`Delete article "${article.title}"? This cannot be undone.`, `Hapus artikel "${article.title}"? Tindakan ini tidak dapat dibatalkan.`))) {
      save({ ...data, articles: data.articles.filter((a) => a.id !== article.id) }, t("Article deleted.", "Artikel dihapus."));
    }
  }
  function deleteKeyword(keyword: Keyword) {
    if (confirm(t(`Delete keyword "${keyword.term}"? This cannot be undone.`, `Hapus keyword "${keyword.term}"? Tindakan ini tidak dapat dibatalkan.`))) {
      save({ ...data, keywords: data.keywords.filter((k) => k.id !== keyword.id) }, t("Keyword deleted.", "Keyword dihapus."));
    }
  }
  async function importCsv(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    input.value = "";
    const result = importKeywords(data, currentSite.id, text);
    const skipped = result.skipped ? t(` ${result.skipped} rows skipped (blank or duplicate).`, ` ${result.skipped} baris dilewati karena kosong atau duplikat.`) : "";
    if (result.added) save(result.data, `${result.added} ${t("keywords imported.", "keyword diimpor.")}${skipped}`);
    else notify(`${t("No new keywords found in this file.", "Tidak ada keyword baru di file ini.")}${skipped}`);
  }
  async function restoreBackup(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const restored = parseWorkspace(await file.text());
    input.value = "";
    if (!restored) return notify(t("Not a valid backup file. Your data was not changed.", "File ini bukan backup yang valid. Data Anda tidak diubah."));
    if (confirm(t(`Replace your entire workspace with this backup (${restored.sites.length} websites, ${restored.keywords.length} keywords, ${restored.articles.length} articles)? Current data will be overwritten.`, `Ganti seluruh workspace dengan backup ini (${restored.sites.length} website, ${restored.keywords.length} keyword, ${restored.articles.length} artikel)? Data saat ini akan tertimpa.`))) {
      save(restored, t("Backup restored.", "Backup berhasil dipulihkan."));
    }
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `hone-seo-dashboard-backup-${localDate(new Date())}.json`; a.click(); URL.revokeObjectURL(url);
    notify(t("JSON backup downloaded.", "Backup JSON berhasil diunduh."));
  }
  function resetDemo() {
    if (confirm(t("Replace all websites, keywords, and articles with sample data across all devices? This cannot be undone. Download a backup first if you still need your data.", "Ganti semua website, keyword, dan artikel dengan data contoh, di semua perangkat? Tindakan ini tidak dapat dibatalkan. Unduh cadangan dulu kalau datanya masih diperlukan."))) {
      save(createSeed(), t("Sample data restored.", "Data demo berhasil dipulihkan."));
    }
  }

  const openArticle = openArticleId ? articles.find((a) => a.id === openArticleId) ?? null : null;
  const statusTag = (a: Article) => <span className={statusClass(a.status)}>{statusLabels[a.status]}</span>;
  const dueLabel = (a: Article) => <span className={isLate(a) ? "late" : undefined}>{formatDate(a.dueDate)}{isLate(a) && t(" · overdue", " · terlambat")}</span>;
  const newArticle = <button className="button button-primary" onClick={() => setDialog({ type: "article" })}><Plus size={16} aria-hidden="true"/> {t("New article", "Artikel baru")}</button>;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">{t("Skip to main content", "Langsung ke konten utama")}</a>
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-lockup"><BrandLockup/><button className="icon-button mobile-only" onClick={() => setMobileNav(false)} aria-label={t("Close menu", "Tutup menu")}><X size={20}/></button></div>
        <TenantSwitcher demo={demo} notify={notify}/>
        <div className="site-switcher">
          <div><span>{t("Active website", "Website aktif")}</span><strong>{currentSite.domain}</strong></div>
          <ChevronDown size={16} aria-hidden="true"/>
          <select aria-label={t("Select active website", "Pilih website aktif")} value={currentSite.id} onChange={(e) => { const site = data.sites.find((s) => s.id === e.target.value); if (site) activateSite(site); }}>{data.sites.map((s) => <option key={s.id} value={s.id}>{s.domain}</option>)}</select>
        </div>
        <nav className="side-nav" aria-label={t("Main navigation", "Menu utama")}>
          {navKeys.map(({ key, en, id, icon: Icon }) => {
            const total = key === "keywords" ? keywords.length : key === "content" ? articles.length : 0;
            return <a key={key} href={`#${key}`} className="nav-link" aria-current={active === key ? "page" : undefined} onClick={() => { setMobileNav(false); if (key === "content") setOpenArticleId(null); }}><Icon size={18} aria-hidden="true"/><span>{locale === "id" ? id : en}</span>{total > 0 && <span className="nav-count">{total}</span>}</a>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="lang-switch" role="group" aria-label={t("Language", "Bahasa")}>
            <button type="button" aria-pressed={locale === "en"} onClick={() => setLocale("en")}>EN (US)</button>
            <button type="button" aria-pressed={locale === "id"} onClick={() => setLocale("id")}>ID</button>
          </div>
          <button className="button button-quiet" onClick={exportData}><Download size={15} aria-hidden="true"/> {t("Download backup", "Unduh cadangan")}</button>
          {canSignOut && <form action="/api/auth/logout" method="post"><button className="button button-quiet"><LogOut size={15} aria-hidden="true"/> {t("Sign out", "Keluar")}</button></form>}
        </div>
      </aside>
      {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label={t("Close menu", "Tutup menu")}/>}

      <main id="main-content" className="main-area" tabIndex={-1}>
        <div className="mobile-bar"><button className="icon-button" onClick={() => setMobileNav(true)} aria-label={t("Open menu", "Buka menu")} aria-expanded={mobileNav}><Menu size={20}/></button><BrandLockup/></div>
        <div className="page-content">
          {demo && <div className="notice"><Info size={18} aria-hidden="true"/><div><strong>{t("Demo mode", "Mode demo")}</strong><span>{t("All data shown here is sample data. Changes are reset when you reload the page.", "Semua data di sini contoh. Perubahan hilang saat halaman dimuat ulang.")}</span></div><a className="button button-secondary" href="https://github.com/Mas-Hanafi/hone-seo-dashboard">{t("Source code", "Kode sumber")}</a></div>}
          {saveError && <div className="notice" role="alert"><AlertTriangle size={18} aria-hidden="true"/><div><strong>{t("Last change not saved", "Perubahan terakhir belum tersimpan")}</strong><span>{saveError} {t("Do not close this page yet.", "Jangan tutup halaman ini dulu.")}</span></div><button className="button button-secondary" onClick={() => save(data, t("Changes saved.", "Perubahan tersimpan."))}>{t("Retry save", "Simpan lagi")}</button></div>}
          {active === "overview" && <>
            <PageHeading title={currentSite.domain} subtitle={t("Google search performance and upcoming content work.", "Performa di Google dan pekerjaan konten berikutnya.")} action={newArticle}/>
            {isDemo && <div className="notice"><AlertTriangle size={18} aria-hidden="true"/><div><strong>{t("Illustrative sample data", "Ini data contoh")}</strong><span>{t("The numbers, keywords, and articles below are sample data. Add your own website to view real Google Search Console data.", "Angka, keyword, dan artikel di bawah bukan data sungguhan. Tambahkan website Anda untuk melihat data Google Search Console.")}</span></div><a className="button button-secondary" href="#sites">{t("Add website", "Tambah website")}</a></div>}
            <SearchPerformance key={currentSite.id} site={currentSite} notify={notify}>
              <section className="panel side-panel">
                <h2>{t("Needs attention", "Perlu dikerjakan")}</h2>
                {tasks.length ? <div className="task-list">{tasks.map((task) => <TaskLink key={task.title} href={`#${task.page}`} title={task.title} detail={task.detail}/>)}</div> : <p className="quiet">{t("Nothing urgent right now.", "Tidak ada yang mendesak.")}</p>}
                {upcoming.length > 0 && <><h2>{t("Upcoming content", "Konten berikutnya")}</h2><ul className="upcoming-list">{upcoming.map((a) => <li key={a.id}><button onClick={() => openArticleInStudio(a)}><strong>{a.title}</strong><small>{dueLabel(a)}</small></button>{statusTag(a)}</li>)}</ul></>}
              </section>
            </SearchPerformance>
          </>}

          {active === "hospitality" && <>
            <PageHeading title={t("Hospitality SEO", "Hospitality SEO")} subtitle={t(`Guest-intent clusters, JSON-LD schema generator, and Local SEO / GBP readiness for ${currentSite.domain}.`, `Cluster intent tamu, generator schema JSON-LD, dan kesiapan Local SEO / GBP untuk ${currentSite.domain}.`)}/>
            <HospitalitySeoPanel
              key={currentSite.id}
              site={currentSite}
              keywords={keywords}
              onApplyClusters={applyClusterUpdates}
              onCreateArticleFromKeyword={createArticleFromKeyword}
              notify={notify}
            />
          </>}

          {active === "concierge" && <>
            <PageHeading title={t("H One Concierge AI", "H One Concierge AI")} subtitle={t(`24/7 hospitality knowledge base, guest chat simulator, and lead handover for ${currentSite.name}.`, `Knowledge base properti, simulator chat tamu 24/7, dan inbox lead untuk ${currentSite.name}.`)}/>
            <ConciergeAiPanel key={currentSite.id} site={currentSite} demo={demo} notify={notify}/>
          </>}

          {active === "booking" && <>
            <PageHeading title={t("H One Direct Booking", "H One Direct Booking")} subtitle={t(`Commission-free room, villa, spa & event booking engine with DOKU Checkout for ${currentSite.name}.`, `Katalog kamar, vila, spa & paket acara dengan checkout langsung DOKU tanpa komisi OTA untuk ${currentSite.name}.`)}/>
            <DirectBookingPanel key={currentSite.id} site={currentSite} demo={demo} notify={notify}/>
          </>}

          {active === "crm" && <>
            <PageHeading title={t("H One Guest CRM", "H One Guest CRM")} subtitle={t(`Unified guest profiles, stay history, and segmentation (VIP, Repeat, Family, MICE, Wedding) for ${currentSite.name}.`, `Profil tamu terpusat, riwayat menginap, dan segmentasi (VIP, Repeat, Keluarga, MICE, Wedding) untuk ${currentSite.name}.`)}/>
            <GuestCrmPanel key={currentSite.id} site={currentSite} demo={demo} notify={notify}/>
          </>}

          {active === "campaigns" && <>
            <PageHeading title={t("H One Campaigns", "H One Campaigns")} subtitle={t(`WhatsApp & Email hospitality campaigns (Pre-Arrival, Post-Stay Review, Low Season, Win-Back) for ${currentSite.name}.`, `Kampanye WhatsApp & Email hospitality (Pre-Arrival, Post-Stay Review, Promo Low Season, Win-Back) untuk ${currentSite.name}.`)}/>
            <CampaignsPanel key={currentSite.id} site={currentSite} demo={demo} notify={notify}/>
          </>}

          {active === "sites" && <>
            <PageHeading title={t("Websites", "Website")} subtitle={t("Websites tracked in this dashboard.", "Website yang dipantau dari dashboard ini.")} action={<button className="button button-primary" onClick={() => setDialog({ type: "site" })}><Plus size={16} aria-hidden="true"/> {t("Add website", "Tambah website")}</button>}/>
            <section className="panel list">{data.sites.map((site) => <div className="list-row" key={site.id}>
              <div className="list-main"><strong>{site.name}</strong><a href={`https://${site.domain}`} target="_blank" rel="noreferrer">{site.domain} <ExternalLink size={13} aria-hidden="true"/><span className="sr-only">{t(" (new tab)", " (tab baru)")}</span></a></div>
              <span className="list-meta">{t("Added", "Ditambahkan")} {formatDate(localDate(new Date(site.createdAt)))}</span>
              {site.id === currentSite.id ? <span className="tag tag-good">{t("Active", "Aktif")}</span> : <button className="button button-secondary" onClick={() => activateSite(site)}>{t("Set active", "Jadikan aktif")}</button>}
              <div className="row-actions"><button className="icon-button" onClick={() => setDialog({ type: "site", site })} title={t("Edit website", "Ubah website")} aria-label={`${t("Edit", "Ubah")} ${site.domain}`}><Pencil size={16}/></button><button className="icon-button row-delete" disabled={data.sites.length === 1} onClick={() => deleteSite(site)} title={data.sites.length === 1 ? t("The last website cannot be deleted", "Website terakhir tidak bisa dihapus") : t("Delete website", "Hapus website")} aria-label={`${t("Delete", "Hapus")} ${site.domain}`}><Trash2 size={16}/></button></div>
            </div>)}</section>
            <p className="footnote">{t("Search Console data is stored separately and remains even if a website is removed from this list.", "Data Search Console disimpan terpisah, dan tetap ada walau website dihapus dari daftar.")}</p>
          </>}

          {active === "keywords" && <>
            <PageHeading title={t("Keywords", "Keyword")} subtitle={t(`Keywords, topic clusters, and URL map for ${currentSite.domain}.`, `Keyword, cluster topik, dan peta URL untuk ${currentSite.domain}.`)} action={<><button className="button button-secondary" onClick={() => csvInput.current?.click()}><Upload size={15} aria-hidden="true"/> {t("Import CSV", "Impor CSV")}</button><input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={importCsv}/></>}/>
            <section className="panel"><form className="keyword-form" onSubmit={(e) => submitKeyword(e)}><KeywordFields/><button className="button button-primary" type="submit"><Plus size={16} aria-hidden="true"/> {t("Add", "Tambah")}</button></form></section>
            <KeywordIntelligence
              keywords={keywords}
              articles={articles}
              onEditKeyword={(keyword) => setDialog({ type: "keyword", keyword })}
              onDeleteKeyword={deleteKeyword}
              onApplyClusters={applyClusterUpdates}
              onCreateArticleFromKeyword={createArticleFromKeyword}
              onOpenArticle={openArticleInStudio}
            />
            <p className="footnote">{t("Priority is your own editorial judgment, not search volume or keyword difficulty. CSV import recognizes Keyword, Intent, Cluster, Priority, and Target URL columns automatically.", "Prioritas adalah penilaian Anda sendiri, bukan volume pencarian atau tingkat kesulitan; data itu belum terhubung. Saat impor CSV, kolom Keyword, Intent, Cluster, Priority, dan Target URL dikenali otomatis.")}</p>
          </>}

          {active === "content" && (openArticle ? (
            <ContentStudio
              key={openArticle.id}
              article={openArticle}
              site={currentSite}
              siteKeywords={keywords}
              siteArticles={articles}
              demo={demo}
              onSaveArticle={saveArticle}
              onBack={() => setOpenArticleId(null)}
              notify={notify}
            />
          ) : <>
            <PageHeading title={t("Content", "Konten")} subtitle={articles.length ? t(`${articles.length} articles · ${count("Review")} awaiting review · ${count("Published")} published`, `${articles.length} artikel · ${count("Review")} menunggu review · ${count("Published")} terbit`) : t("Briefs, Markdown editor, fact-checking, and version history.", "Brief, editor Markdown, cek fakta, dan riwayat versi.")} action={newArticle}/>
            <section className="panel list">{articles.map((a) => {
              const hasAi = a.contentOrigin === "ai_suggestion" || a.brief?.origin === "ai_suggestion";
              const versionCount = a.versions?.length ?? 0;
              return <div className="list-row" key={a.id}>
                <div className="list-main">
                  <button type="button" className="article-title-btn" onClick={() => openArticleInStudio(a)}><strong>{a.title}</strong></button>
                  <span>
                    {a.keyword || t("No primary keyword yet", "Belum ada keyword utama")}
                    {a.targetUrl && <> · <code>{a.targetUrl}</code></>}
                    {versionCount > 0 && ` · ${versionCount} ${t(versionCount > 1 ? "versions" : "version", "versi")}`}
                    {hasAi && !a.approvedAt && t(" · AI suggestion (unapproved)", " · Saran AI (belum disetujui)")}
                    {a.approvedAt && t(" · Approved", " · Disetujui")}
                  </span>
                </div>
                <span className="list-meta">{dueLabel(a)}</span>
                <select className={`status-select ${statusClass(a.status)}`} value={a.status} onChange={(e) => updateArticleStatus(a.id, e.target.value as Article["status"])} aria-label={`${t("Status", "Status")} ${a.title}`}>{STATUSES.map((s) => <option key={s} value={s}>{statusLabels[s]}</option>)}</select>
                <div className="row-actions">
                  <button className="button button-secondary button-compact" onClick={() => openArticleInStudio(a)}><BookOpen size={14} aria-hidden="true"/> Studio</button>
                  <button className="icon-button" onClick={() => setDialog({ type: "article", article: a })} title={t("Edit article metadata", "Ubah metadata artikel")} aria-label={`${t("Edit", "Ubah")} ${a.title}`}><Pencil size={16}/></button>
                  <button className="icon-button row-delete" onClick={() => deleteArticle(a)} title={t("Delete article", "Hapus artikel")} aria-label={`${t("Delete", "Hapus")} ${a.title}`}><Trash2 size={16}/></button>
                </div>
              </div>;
            })}{!articles.length && <EmptyState title={t("No articles yet", "Belum ada artikel")} text={t("Add an article idea with a target date, then open Studio to write briefs and Markdown drafts.", "Catat ide artikel beserta tanggal targetnya, lalu buka Studio untuk menyusun brief dan draf Markdown.")}/>}</section>
          </>)}

          {active === "calendar" && <>
            <PageHeading title={t("Calendar", "Kalender")} subtitle={t("All articles ordered by target date.", "Semua artikel menurut tanggal target.")} action={newArticle}/>
            <section className="panel list">{byDate.map((a, i) => <div key={a.id}>
              {a.dueDate.slice(0, 7) !== byDate[i - 1]?.dueDate.slice(0, 7) && <h2 className="month">{new Intl.DateTimeFormat(intlLocale, { month: "long", year: "numeric" }).format(new Date(`${a.dueDate}T00:00:00`))}</h2>}
              <div className="list-row"><div className="date-block"><strong>{Number(a.dueDate.slice(8))}</strong><span>{new Intl.DateTimeFormat(intlLocale, { weekday: "short" }).format(new Date(`${a.dueDate}T00:00:00`))}</span></div><div className="list-main"><strong>{a.title}</strong><span>{a.keyword || t("No primary keyword yet", "Belum ada keyword utama")}</span></div>{isLate(a) && <span className="late">{t("Overdue", "Terlambat")}</span>}{statusTag(a)}<button className="icon-button" onClick={() => setDialog({ type: "article", article: a })} title={t("Edit article", "Ubah artikel")} aria-label={`${t("Edit", "Ubah")} ${a.title}`}><Pencil size={16}/></button></div>
            </div>)}{!articles.length && <EmptyState title={t("Calendar is empty", "Kalender masih kosong")} text={t("Articles appear here by their target date.", "Artikel muncul di sini sesuai tanggal targetnya.")}/>}</section>
          </>}

          {active === "audit" && <>
            <PageHeading title={t("Audit", "Audit")} subtitle={t("Read-only technical crawler, issue evidence, and run comparison.", "Crawler teknis read-only, bukti temuan, dan perbandingan antar run.")}/>
            <SeoAuditPanel key={currentSite.id} site={currentSite} demo={demo} notify={notify}/>
          </>}

          {active === "integrations" && <>
            <PageHeading title={t("Data & Links", "Data & Link")} subtitle={t("Google Analytics 4, Bing Webmaster Tools, and backlink snapshot tracking.", "Google Analytics 4, Bing Webmaster Tools, dan pelacakan snapshot backlink.")}/>
            <IntegrationsHub key={currentSite.id} site={currentSite} demo={demo} notify={notify}/>
          </>}

          {active === "weekly" && <>
            <PageHeading title={t("AI & Weekly", "AI & Mingguan")} subtitle={t("Evidence-grounded weekly review, task proposals, and sampled AI visibility tests.", "Ringkasan mingguan berbasis bukti, review usulan tugas, dan uji sampel AI Visibility.")}/>
            <VisibilityWeeklyCenter key={currentSite.id} site={currentSite} demo={demo} notify={notify}/>
          </>}

          {active === "settings" && <>
            <PageHeading title={t("Settings", "Pengaturan")} subtitle={t("Data sources, language, and backups.", "Sumber data, bahasa, dan cadangan.")}/>
            <div className="two-columns">
              <section className="panel"><PanelHeading title={t("Data sources", "Sumber data")} note={t(`For ${currentSite.domain}`, `Untuk ${currentSite.domain}`)}/>{demo ? <IntegrationRow name="Google Search Console" detail={t("Connected on your self-hosted instance", "Tersambung di versi yang Anda pasang sendiri")} state={t("Not in demo", "Tidak di demo")}/> : <SearchConsoleSettings site={currentSite} notify={notify} onChoose={chooseProperty} onSynced={() => go("overview")}/>}<Ga4SettingsRow key={`ga4-${currentSite.id}`} site={currentSite} demo={demo} onChooseGa4={chooseGa4Property} notify={notify}/><BingSettingsRow key={`bing-${currentSite.id}`} site={currentSite} demo={demo} onChooseBing={chooseBingSite} notify={notify}/><AiProviderSettings demo={demo}/></section>
              <section className="panel"><PanelHeading title={t("Data & backup", "Data & cadangan")} note={t("Websites, keywords, and articles. Excludes Search Console history.", "Website, keyword, dan artikel. Tidak termasuk data Search Console.")}/>
                <div className="setting-row"><div><strong>{t("Download backup", "Unduh cadangan")}</strong><span>{t("All workspace data in one JSON file.", "Semua data dalam satu file JSON.")}</span></div><button className="button button-secondary" onClick={exportData}><Download size={15} aria-hidden="true"/> {t("Download", "Unduh")}</button></div>
                <div className="setting-row"><div><strong>{t("Restore backup", "Pulihkan cadangan")}</strong><span>{t("Replaces all workspace data from a JSON file.", "Mengganti semua data dengan isi file.")}</span></div><button className="button button-secondary" onClick={() => backupInput.current?.click()}><Upload size={15} aria-hidden="true"/> {t("Restore", "Pulihkan")}</button><input ref={backupInput} type="file" accept=".json,application/json" hidden onChange={restoreBackup}/></div>
                <div className="setting-row"><div><strong>{t("Reset to sample data", "Kembali ke data contoh")}</strong><span>{t("Deletes all websites, keywords, and articles.", "Menghapus semua website, keyword, dan artikel.")}</span></div><button className="button button-danger" onClick={resetDemo}><Trash2 size={15} aria-hidden="true"/> {t("Reset", "Reset")}</button></div>
              </section>
            </div>
            <BillingPanel demo={demo} notify={notify}/>
            <p className="footnote">{t("Never place API keys or client secrets in code or public repositories. Store them in .env.local or Vercel environment variables.", "Jangan menaruh API key atau client secret di kode maupun repository publik. Simpan di .env.local atau pengaturan Vercel.")}</p>
          </>}
        </div>
      </main>

      {dialog?.type === "site" && <Modal title={dialog.site ? t("Edit website", "Ubah website") : t("Add website", "Tambah website")} subtitle={t("Domain to monitor.", "Domain yang ingin dipantau.")} onClose={() => setDialog(null)}><form className="modal-form" onSubmit={(e) => submitSite(e, dialog.site)}><label className="field"><span>{t("Website name", "Nama website")}</span><input name="name" defaultValue={dialog.site?.name} placeholder={t("My blog", "Blog saya")} maxLength={120} required/></label><label className="field"><span>{t("Domain", "Domain")}</span><input name="domain" defaultValue={dialog.site?.domain} placeholder="example.org" required/></label><DialogActions label={dialog.site ? t("Save", "Simpan") : t("Add website", "Tambah website")} onCancel={() => setDialog(null)}/></form></Modal>}
      {dialog?.type === "article" && <Modal title={dialog.article ? t("Edit article", "Ubah artikel") : t("New article", "Artikel baru")} subtitle={currentSite.domain} onClose={() => setDialog(null)}><form className="modal-form" onSubmit={(e) => submitArticle(e, dialog.article)}><label className="field"><span>{t("Title", "Judul")}</span><input name="title" defaultValue={dialog.article?.title} placeholder={t("Working title", "Judul sementara")} required/></label><label className="field"><span>{t("Primary keyword (optional)", "Keyword utama (opsional)")}</span><input name="keyword" defaultValue={dialog.article?.keyword}/></label><label className="field"><span>{t("Target URL (optional)", "URL target (opsional)")}</span><input name="targetUrl" defaultValue={dialog.article?.targetUrl} placeholder="/article-slug"/></label><label className="field"><span>{t("Target date", "Tanggal target")}</span><input type="date" name="dueDate" defaultValue={dialog.article?.dueDate ?? addDays(7)} max="9999-12-31" required/></label><DialogActions label={dialog.article ? t("Save", "Simpan") : t("Save idea", "Simpan ide")} onCancel={() => setDialog(null)}/></form></Modal>}
      {dialog?.type === "keyword" && <Modal title={t("Edit keyword", "Ubah keyword")} subtitle={currentSite.domain} onClose={() => setDialog(null)}><form className="modal-form" onSubmit={(e) => submitKeyword(e, dialog.keyword)}><KeywordFields keyword={dialog.keyword}/><DialogActions label={t("Save", "Simpan")} onCancel={() => setDialog(null)}/></form></Modal>}
      <div role="status" aria-live="polite">{notice && <div className="toast"><Info size={17} aria-hidden="true"/>{notice}</div>}</div>
    </div>
  );
}

function KeywordFields({ keyword }: { keyword?: Keyword }) {
  const { locale, t } = useLocale();
  return <><label className="field"><span>{t("Keyword", "Keyword")}</span><input name="term" defaultValue={keyword?.term} placeholder={t("e.g. best family beaches", "mis. wisata pantai gunungkidul")} required/></label><label className="field"><span>{t("Search intent", "Maksud pencarian")}</span><select name="intent" defaultValue={keyword?.intent ?? "Informational"}>{INTENTS.map((i) => <option key={i} value={i}>{INTENT_LABELS[locale][i]}</option>)}</select></label><label className="field"><span>{t("Topic / Cluster", "Topik")}</span><input name="cluster" defaultValue={keyword?.cluster} placeholder={t("e.g. Travel guides", "mis. Wisata pantai")}/></label><label className="field"><span>{t("Target URL (optional)", "URL target (opsional)")}</span><input name="targetUrl" defaultValue={keyword?.targetUrl} placeholder="/guide-slug"/></label><label className="field"><span>{t("Priority", "Prioritas")}</span><select name="priority" defaultValue={keyword?.priority ?? "Medium"}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[locale][p]}</option>)}</select></label></>;
}
function DialogActions({ label, onCancel }: { label: string; onCancel: () => void }) {
  const { t } = useLocale();
  return <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onCancel}>{t("Cancel", "Batal")}</button><button type="submit" className="button button-primary">{label}</button></div>;
}
