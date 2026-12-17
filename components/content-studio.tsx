"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, Copy, Download, ExternalLink, FileCheck2,
  FileText, History, Plus, RotateCcw, Save, ShieldCheck, Sparkles, Trash2, Wand2
} from "lucide-react";
import { EmptyState, IntegrationRow, PanelHeading } from "@/components/ui";
import { fetchAiStatus, messageOf, requestAiBrief, requestAiDraft, type AiStatus } from "@/lib/api";
import { appendArticleVersion, buildTemplateBrief, countWords, exportArticleMarkdown } from "@/lib/content";
import { parseMarkdown, type InlineToken } from "@/lib/markdown";
import {
  INTENTS, isCalendarDate, isSafeHttpUrl, normalizeTargetUrl, slugify, STATUSES, uid,
  type AiMeta, type Article, type ArticleVersion, type ContentBrief, type ContentOrigin, type FactCheckItem, type Keyword, type Site
} from "@/lib/workspace";

const STATUS_LABELS: Record<Article["status"], string> = { Idea: "Ide", Research: "Riset", Draft: "Draf", Review: "Review", Ready: "Siap terbit", Published: "Terbit" };
const INTENT_LABELS: Record<Keyword["intent"], string> = { Informational: "Informasional", Commercial: "Komersial", Transactional: "Transaksional", Navigational: "Navigasional" };
const ORIGIN_LABELS: Record<ContentOrigin, string> = { manual: "Manual", template: "Template lokal", ai_suggestion: "Saran AI" };

type StudioTab = "brief" | "editor" | "facts" | "versions";
type EditorView = "write" | "split" | "preview";

function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

function linesToList(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function renderInline(tokens: InlineToken[]) {
  return tokens.map((token, i) => {
    if (token.type === "text") return <span key={i}>{token.value}</span>;
    if (token.type === "strong") return <strong key={i}>{token.value}</strong>;
    if (token.type === "em") return <em key={i}>{token.value}</em>;
    if (token.type === "code") return <code key={i} className="inline-code">{token.value}</code>;
    return <a key={i} href={token.href} target={token.href.startsWith("http") ? "_blank" : undefined} rel={token.href.startsWith("http") ? "noreferrer" : undefined}>{token.label}</a>;
  });
}

function MarkdownPreview({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  if (!blocks.length) return <p className="muted-text">Belum ada isi draf. Tulis Markdown di sisi kiri untuk melihat pratinjau.</p>;
  return (
    <div className="md-preview">
      {blocks.map((block, i) => {
        if (block.type === "heading") {
          const Tag = `h${block.level}` as "h1" | "h2" | "h3" | "h4";
          return <Tag key={i}>{renderInline(block.tokens)}</Tag>;
        }
        if (block.type === "paragraph") return <p key={i}>{renderInline(block.tokens)}</p>;
        if (block.type === "blockquote") return <blockquote key={i}>{renderInline(block.tokens)}</blockquote>;
        if (block.type === "code") return <pre key={i}><code>{block.code}</code></pre>;
        if (block.type === "hr") return <hr key={i}/>;
        if (block.type === "ul") return <ul key={i}>{block.items.map((item, j) => <li key={j}>{renderInline(item)}</li>)}</ul>;
        return <ol key={i}>{block.items.map((item, j) => <li key={j}>{renderInline(item)}</li>)}</ol>;
      })}
    </div>
  );
}

export function AiProviderSettings({ demo }: { demo: boolean }) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    fetchAiStatus().then((res) => { if (!cancelled) setStatus(res); }, () => { if (!cancelled) setStatus({ configured: false, provider: null, model: null }); });
    return () => { cancelled = true; };
  }, [demo]);

  if (demo) return <IntegrationRow name="Penyedia AI" detail="Bantuan brief dan draf (template lokal tetap aktif di mode demo)" state="Mode demo"/>;
  if (!status) return <IntegrationRow name="Penyedia AI" detail="Memeriksa konfigurasi GEMINI_API_KEY / OPENAI_API_KEY…" state="Memeriksa"/>;
  if (status.configured) {
    return <IntegrationRow name="Penyedia AI" detail={`Aktif via ${status.provider?.toUpperCase()} (${status.model}). Output selalu berlabel Saran AI dan wajib persetujuan editor.`} state="Terhubung"/>;
  }
  return <IntegrationRow name="Penyedia AI" detail="Opsional. Isi GEMINI_API_KEY atau OPENAI_API_KEY di .env.local. Tanpa API key, template brief lokal tetap berfungsi penuh." state="Mode lokal"/>;
}

export function ContentStudio({
  article,
  site,
  siteKeywords,
  siteArticles,
  demo,
  onSaveArticle,
  onBack,
  notify,
}: {
  article: Article;
  site: Site;
  siteKeywords: Keyword[];
  siteArticles: Article[];
  demo: boolean;
  onSaveArticle: (next: Article, message: string) => void;
  onBack: () => void;
  notify: (message: string) => void;
}) {
  const matchedKeyword = siteKeywords.find((k) => k.term.trim().toLowerCase() === article.keyword.trim().toLowerCase());
  const [tab, setTab] = useState<StudioTab>(article.content ? "editor" : "brief");
  const [editorView, setEditorView] = useState<EditorView>("split");
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [busyAi, setBusyAi] = useState(false);

  // Editable article metadata & markdown draft state
  const [title, setTitle] = useState(article.title);
  const [slug, setSlug] = useState(article.slug ?? slugify(article.title));
  const [targetUrl, setTargetUrl] = useState(article.targetUrl ?? "");
  const [keyword, setKeyword] = useState(article.keyword);
  const [dueDate, setDueDate] = useState(article.dueDate);
  const [status, setStatus] = useState<Article["status"]>(article.status);
  const [content, setContent] = useState(article.content ?? "");
  const [contentOrigin, setContentOrigin] = useState<ContentOrigin>(article.contentOrigin ?? "manual");
  const [contentAiMeta, setContentAiMeta] = useState<AiMeta | undefined>(article.aiMeta);
  const [versionNote, setVersionNote] = useState("");

  // Editable brief state
  const initialBrief = article.brief;
  const [audience, setAudience] = useState(initialBrief?.audience ?? "");
  const [searchIntent, setSearchIntent] = useState<Keyword["intent"]>(initialBrief?.searchIntent ?? matchedKeyword?.intent ?? "Informational");
  const [angle, setAngle] = useState(initialBrief?.angle ?? "");
  const [outlineText, setOutlineText] = useState(initialBrief?.outline.join("\n") ?? "");
  const [secondaryText, setSecondaryText] = useState(initialBrief?.secondaryKeywords.join("\n") ?? "");
  const [linksText, setLinksText] = useState(initialBrief?.internalLinks.join("\n") ?? "");
  const [notes, setNotes] = useState(initialBrief?.notes ?? "");
  const [briefOrigin, setBriefOrigin] = useState<ContentOrigin>(initialBrief?.origin ?? "manual");
  const [briefAiMeta, setBriefAiMeta] = useState<AiMeta | undefined>(initialBrief?.aiMeta);

  // Fact-check form state
  const [claim, setClaim] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [factNote, setFactNote] = useState("");

  // Version inspection state
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    fetchAiStatus().then((res) => { if (!cancelled) setAiStatus(res); }, () => undefined);
    return () => { cancelled = true; };
  }, [demo]);

  const factChecks = article.factChecks ?? [];
  const versions = article.versions ?? [];
  const verifiedFacts = factChecks.filter((f) => f.verified).length;
  const unverifiedFacts = factChecks.length - verifiedFacts;
  const stats = countWords(content);
  const hasAiDraft = contentOrigin === "ai_suggestion" || briefOrigin === "ai_suggestion";
  const needsApproval = hasAiDraft && !article.approvedAt;

  function buildCurrentBrief(approvedAt = article.brief?.approvedAt): ContentBrief {
    return {
      audience: audience.trim(),
      searchIntent,
      angle: angle.trim(),
      outline: linesToList(outlineText),
      secondaryKeywords: linesToList(secondaryText),
      internalLinks: linesToList(linksText),
      notes: notes.trim(),
      origin: briefOrigin,
      ...(briefAiMeta ? { aiMeta: briefAiMeta } : {}),
      ...(approvedAt ? { approvedAt } : {}),
    };
  }

  function applyBriefToForm(next: ContentBrief) {
    setAudience(next.audience);
    setSearchIntent(next.searchIntent);
    setAngle(next.angle);
    setOutlineText(next.outline.join("\n"));
    setSecondaryText(next.secondaryKeywords.join("\n"));
    setLinksText(next.internalLinks.join("\n"));
    setNotes(next.notes);
    setBriefOrigin(next.origin);
    setBriefAiMeta(next.aiMeta);
  }

  function generateTemplateBrief() {
    if ((audience.trim() || outlineText.trim()) && !confirm("Ganti isi brief saat ini dengan template lokal?")) return;
    const generated = buildTemplateBrief({
      title,
      keyword,
      intent: searchIntent,
      cluster: matchedKeyword?.cluster ?? "Uncategorized",
      siteKeywords,
      siteArticles,
      currentArticleId: article.id,
    });
    applyBriefToForm(generated);
    onSaveArticle({ ...article, brief: generated, updatedAt: new Date().toISOString() }, "Brief dibuat dari template lokal.");
  }

  async function generateAiBriefClick() {
    if (demo) return notify("Saran AI nonaktif di mode demo. Gunakan template brief lokal.");
    if ((audience.trim() || outlineText.trim()) && !confirm("Ganti isi brief saat ini dengan saran AI? Anda tetap bisa mengeditnya.")) return;
    setBusyAi(true);
    try {
      const secondaryKeywords = siteKeywords
        .filter((k) => k.term.trim().toLowerCase() !== keyword.trim().toLowerCase() && matchedKeyword?.cluster && k.cluster === matchedKeyword.cluster)
        .map((k) => k.term);
      const existingUrls = siteArticles
        .filter((a) => a.id !== article.id && (a.targetUrl || a.slug))
        .map((a) => `${a.title} (${a.targetUrl || `/${a.slug}`})`);
      const generated = await requestAiBrief({
        siteDomain: site.domain,
        title: title.trim() || article.title,
        keyword: keyword.trim(),
        intent: searchIntent,
        cluster: matchedKeyword?.cluster ?? "Uncategorized",
        secondaryKeywords,
        existingUrls,
      });
      applyBriefToForm(generated);
      // Clear approval because AI generated new content requiring human review
      onSaveArticle({ ...article, brief: generated, approvedAt: undefined, updatedAt: new Date().toISOString() }, "Saran brief AI dibuat. Periksa dan setujui sebelum digunakan.");
    } catch (error) {
      notify(messageOf(error));
    } finally {
      setBusyAi(false);
    }
  }

  function saveBrief(approve = false) {
    const approvedAt = approve ? new Date().toISOString() : article.brief?.approvedAt;
    const nextBrief = buildCurrentBrief(approvedAt);
    onSaveArticle({ ...article, brief: nextBrief, updatedAt: new Date().toISOString() }, approve ? "Brief disimpan dan disetujui." : "Brief konten disimpan.");
  }

  async function generateAiDraftClick() {
    if (demo) return notify("Saran AI nonaktif di mode demo. Anda tetap bisa menulis Markdown secara manual.");
    if (content.trim() && !confirm("Ganti isi editor dengan draf awal saran AI? Versi sebelumnya yang sudah disimpan tetap aman di Riwayat Versi.")) return;
    const brief = buildCurrentBrief();
    if (!brief.outline.length) return notify("Buat atau isi outline di tab Brief Konten terlebih dahulu.");
    setBusyAi(true);
    try {
      const result = await requestAiDraft({
        siteDomain: site.domain,
        title: title.trim() || article.title,
        keyword: keyword.trim(),
        brief,
      });
      setContent(result.content);
      setContentOrigin("ai_suggestion");
      setContentAiMeta(result.aiMeta);
      const updated = appendArticleVersion(
        { ...article, brief, approvedAt: undefined },
        {
          title: title.trim() || article.title,
          content: result.content,
          note: `Draf awal saran AI (${result.aiMeta.provider}/${result.aiMeta.model})`,
          status: status === "Idea" ? "Draft" : status,
          origin: "ai_suggestion",
          aiMeta: result.aiMeta,
        },
      );
      if (status === "Idea") setStatus("Draft");
      onSaveArticle(updated, "Draf awal saran AI dibuat & dicatat di Riwayat Versi. Wajib review manusia.");
    } catch (error) {
      notify(messageOf(error));
    } finally {
      setBusyAi(false);
    }
  }

  function checkReadyOrPublish(nextStatus: Article["status"]): boolean {
    if (nextStatus !== "Ready" && nextStatus !== "Published") return true;
    const warnings: string[] = [];
    if (needsApproval) warnings.push("masih ada konten/brief saran AI yang belum disetujui editor");
    if (unverifiedFacts > 0) warnings.push(`${unverifiedFacts} item cek fakta belum terverifikasi`);
    if (!warnings.length) return true;
    return confirm(`Perhatian: ${warnings.join(" dan ")}. Tetap ubah status ke "${STATUS_LABELS[nextStatus]}"?`);
  }

  function handleStatusChange(nextStatus: Article["status"]) {
    if (!checkReadyOrPublish(nextStatus)) return;
    setStatus(nextStatus);
    onSaveArticle({ ...article, status: nextStatus, updatedAt: new Date().toISOString() }, `Status diubah ke ${STATUS_LABELS[nextStatus]}.`);
  }

  function saveNewVersion(e?: FormEvent) {
    e?.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return notify("Judul artikel tidak boleh kosong.");
    if (!isCalendarDate(dueDate)) return notify("Tanggal target tidak valid.");
    const normalizedUrl = normalizeTargetUrl(targetUrl);
    if (normalizedUrl === null) return notify("URL target tidak valid. Gunakan path seperti /artikel-saya atau URL https://.");
    if (!checkReadyOrPublish(status)) return;

    const cleanSlug = slugify(slug.trim() || cleanTitle);
    setSlug(cleanSlug);
    setTargetUrl(normalizedUrl);

    const nextBase: Article = {
      ...article,
      title: cleanTitle,
      slug: cleanSlug,
      targetUrl: normalizedUrl || undefined,
      keyword: keyword.trim(),
      dueDate,
      status,
      brief: audience.trim() || outlineText.trim() || article.brief ? buildCurrentBrief() : undefined,
    };
    const next = appendArticleVersion(nextBase, {
      title: cleanTitle,
      content,
      note: versionNote.trim() || "Simpan perubahan draf",
      status,
      origin: contentOrigin,
      aiMeta: contentAiMeta,
    });
    setVersionNote("");
    onSaveArticle(next, `Versi #${next.versions?.[0]?.versionNumber ?? 1} berhasil disimpan.`);
  }

  function approveArticle() {
    const now = new Date().toISOString();
    const nextBrief = article.brief ? { ...article.brief, approvedAt: article.brief.approvedAt ?? now } : undefined;
    onSaveArticle({ ...article, brief: nextBrief, approvedAt: now, updatedAt: now }, "Artikel ditandai sudah direview & disetujui editor.");
  }

  function addFactCheck(e: FormEvent) {
    e.preventDefault();
    if (!claim.trim()) return notify("Isi klaim atau data yang perlu diverifikasi.");
    if (sourceUrl.trim() && !isSafeHttpUrl(sourceUrl)) return notify("URL sumber harus diawali http:// atau https://.");
    const item: FactCheckItem = { id: uid("fact"), claim: claim.trim(), sourceUrl: sourceUrl.trim(), verified: false, note: factNote.trim() };
    setClaim(""); setSourceUrl(""); setFactNote("");
    onSaveArticle({ ...article, factChecks: [item, ...factChecks], updatedAt: new Date().toISOString() }, "Item cek fakta ditambahkan.");
  }

  function toggleFactCheck(id: string) {
    onSaveArticle({ ...article, factChecks: factChecks.map((f) => f.id === id ? { ...f, verified: !f.verified } : f), updatedAt: new Date().toISOString() }, "Status cek fakta diperbarui.");
  }

  function deleteFactCheck(id: string) {
    onSaveArticle({ ...article, factChecks: factChecks.filter((f) => f.id !== id), updatedAt: new Date().toISOString() }, "Item cek fakta dihapus.");
  }

  function loadVersionIntoEditor(version: ArticleVersion) {
    if (content !== version.content && !confirm(`Muat isi Versi #${version.versionNumber} ke editor? Riwayat versi lama tetap tidak berubah sampai Anda menyimpan versi baru.`)) return;
    setTitle(version.title);
    setContent(version.content);
    setContentOrigin(version.origin);
    setContentAiMeta(version.aiMeta);
    setVersionNote(`Dipulihkan dari Versi #${version.versionNumber}`);
    setTab("editor");
    notify(`Versi #${version.versionNumber} dimuat ke editor. Klik "Simpan versi baru" untuk mencatatnya.`);
  }

  function currentSnapshot(): Article {
    return {
      ...article,
      title: title.trim() || article.title,
      slug: slug.trim() || slugify(title.trim() || article.title),
      targetUrl: normalizeTargetUrl(targetUrl) || undefined,
      keyword: keyword.trim(),
      dueDate,
      status,
      content,
      contentOrigin,
      aiMeta: contentAiMeta,
      brief: audience.trim() || outlineText.trim() || article.brief ? buildCurrentBrief() : undefined,
    };
  }

  function downloadMarkdown() {
    const { filename, markdown } = exportArticleMarkdown(currentSnapshot(), site);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Artikel diekspor sebagai ${filename}.`);
  }

  async function copyMarkdown() {
    const { markdown } = exportArticleMarkdown(currentSnapshot(), site);
    try {
      await navigator.clipboard.writeText(markdown);
      notify("Markdown (dengan frontmatter) disalin ke clipboard.");
    } catch {
      notify("Gagal menyalin ke clipboard. Gunakan tombol Ekspor .md.");
    }
  }

  const inspectedVersion = versions.find((v) => v.id === selectedVersionId) ?? versions[0] ?? null;

  return (
    <div className="studio">
      <div className="studio-top">
        <button type="button" className="button button-secondary" onClick={onBack}><ArrowLeft size={16} aria-hidden="true"/> Semua konten</button>
        <div className="heading-actions">
          <select className={`status-select status status-${status.toLowerCase()}`} value={status} onChange={(e) => handleStatusChange(e.target.value as Article["status"])} aria-label="Status artikel">
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
          {article.approvedAt ? (
            <span className="tag tag-good"><ShieldCheck size={14} aria-hidden="true"/> Disetujui editor</span>
          ) : (
            <button type="button" className="button button-secondary" onClick={approveArticle}><ShieldCheck size={15} aria-hidden="true"/> Tandai disetujui</button>
          )}
          <button type="button" className="button button-secondary" onClick={copyMarkdown}><Copy size={15} aria-hidden="true"/> Salin MD</button>
          <button type="button" className="button button-primary" onClick={downloadMarkdown}><Download size={15} aria-hidden="true"/> Ekspor .md</button>
        </div>
      </div>

      <div className="studio-header">
        <h1>{title || article.title}</h1>
        <p className="muted-text">
          {site.domain}{targetUrl ? targetUrl : `/${slug || slugify(title)}`} · {stats.words} kata{stats.minutes ? ` (~${stats.minutes} menit baca)` : ""} · {versions.length} versi tersimpan
          {article.approvedAt && ` · Disetujui ${formatDateTime(article.approvedAt)}`}
        </p>
      </div>

      {hasAiDraft && (
        <div className="notice" role="status">
          <AlertTriangle size={18} aria-hidden="true"/>
          <div>
            <strong>{article.approvedAt ? "Artikel berbantuan AI (sudah disetujui editor)" : "Mengandung saran AI — wajib review manusia"}</strong>
            <span>
              {contentAiMeta
                ? `Draf dibuat dengan ${contentAiMeta.provider}/${contentAiMeta.model} (${contentAiMeta.promptVersion}, ${formatDateTime(contentAiMeta.generatedAt)}). `
                : briefAiMeta
                  ? `Brief dibuat dengan ${briefAiMeta.provider}/${briefAiMeta.model} (${briefAiMeta.promptVersion}, ${formatDateTime(briefAiMeta.generatedAt)}). `
                  : ""}
              AI tidak pernah menerbitkan artikel otomatis. Verifikasi fakta sebelum dipublikasikan ke CMS Anda.
            </span>
          </div>
          {!article.approvedAt && <button type="button" className="button button-secondary" onClick={approveArticle}>Setujui setelah review</button>}
        </div>
      )}

      <div className="subtab-bar">
        <div className="segmented" role="tablist" aria-label="Bagian Content Studio">
          <button type="button" role="tab" aria-selected={tab === "brief"} onClick={() => setTab("brief")}><FileText size={14} aria-hidden="true"/> Brief Konten</button>
          <button type="button" role="tab" aria-selected={tab === "editor"} onClick={() => setTab("editor")}><Wand2 size={14} aria-hidden="true"/> Editor Markdown</button>
          <button type="button" role="tab" aria-selected={tab === "facts"} onClick={() => setTab("facts")}><FileCheck2 size={14} aria-hidden="true"/> Cek Fakta ({verifiedFacts}/{factChecks.length})</button>
          <button type="button" role="tab" aria-selected={tab === "versions"} onClick={() => setTab("versions")}><History size={14} aria-hidden="true"/> Riwayat Versi ({versions.length})</button>
        </div>
      </div>

      {tab === "brief" && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Brief Konten</h2>
              <p>
                Sumber: <span className={`tag ${briefOrigin === "ai_suggestion" ? "status-review" : ""}`}>{ORIGIN_LABELS[briefOrigin]}</span>
                {article.brief?.approvedAt && <> · <span className="tag tag-good">Brief disetujui</span></>}
              </p>
            </div>
            <div className="heading-actions">
              <button type="button" className="button button-secondary" onClick={generateTemplateBrief}><FileText size={15} aria-hidden="true"/> Template lokal</button>
              <button
                type="button"
                className="button button-secondary"
                onClick={generateAiBriefClick}
                disabled={busyAi || demo || (aiStatus !== null && !aiStatus.configured)}
                title={aiStatus && !aiStatus.configured ? "Isi GEMINI_API_KEY atau OPENAI_API_KEY di .env.local" : "Buat saran brief menggunakan AI"}
              >
                <Sparkles size={15} aria-hidden="true"/> {busyAi ? "Menyusun…" : "Saran brief AI"}
              </button>
            </div>
          </div>

          <div className="brief-grid">
            <label className="field">
              <span>Target pembaca</span>
              <input value={audience} onChange={(e) => { setAudience(e.target.value); setBriefOrigin("manual"); }} placeholder="mis. Wisatawan keluarga yang baru pertama kali ke Gunungkidul"/>
            </label>
            <label className="field">
              <span>Maksud pencarian</span>
              <select value={searchIntent} onChange={(e) => setSearchIntent(e.target.value as Keyword["intent"])}>
                {INTENTS.map((i) => <option key={i} value={i}>{INTENT_LABELS[i]}</option>)}
              </select>
            </label>
            <label className="field brief-full">
              <span>Sudut pandang / nilai tambah artikel</span>
              <input value={angle} onChange={(e) => { setAngle(e.target.value); setBriefOrigin("manual"); }} placeholder="Apa yang membuat artikel ini lebih berguna daripada hasil pencarian lain?"/>
            </label>
            <label className="field brief-full">
              <span>Outline heading (1 baris = 1 bagian)</span>
              <textarea rows={6} value={outlineText} onChange={(e) => { setOutlineText(e.target.value); setBriefOrigin("manual"); }} placeholder={"H1: Judul Utama\nH2: Ringkasan cepat\nH2: Langkah praktis\nH2: FAQ"}/>
            </label>
            <label className="field">
              <span>Keyword pendukung (1 per baris)</span>
              <textarea rows={4} value={secondaryText} onChange={(e) => setSecondaryText(e.target.value)} placeholder="keyword turunan 1&#10;keyword turunan 2"/>
            </label>
            <label className="field">
              <span>Saran internal link (1 per baris)</span>
              <textarea rows={4} value={linksText} onChange={(e) => setLinksText(e.target.value)} placeholder="Judul artikel terkait → /url-artikel"/>
            </label>
            <label className="field brief-full">
              <span>Catatan riset & batasan fakta</span>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catat sumber resmi yang harus dicek, foto asli yang perlu diambil, dll."/>
            </label>
          </div>

          <div className="modal-actions" style={{ marginTop: 16 }}>
            <button type="button" className="button button-secondary" onClick={() => saveBrief(false)}><Save size={15} aria-hidden="true"/> Simpan brief</button>
            <button type="button" className="button button-primary" onClick={() => saveBrief(true)}><Check size={15} aria-hidden="true"/> Simpan & setujui brief</button>
          </div>
        </section>
      )}

      {tab === "editor" && (
        <form className="panel" onSubmit={saveNewVersion}>
          <div className="meta-grid">
            <label className="field">
              <span>Judul artikel</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required/>
            </label>
            <label className="field">
              <span>Keyword utama</span>
              <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="mis. wisata pantai gunungkidul"/>
            </label>
            <label className="field">
              <span>Slug</span>
              <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="panduan-wisata-pantai"/>
            </label>
            <label className="field">
              <span>URL target</span>
              <input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="/panduan-wisata-pantai"/>
            </label>
            <label className="field">
              <span>Tanggal target</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} max="9999-12-31" required/>
            </label>
          </div>

          <div className="editor-toolbar">
            <div className="segmented" role="group" aria-label="Mode tampilan editor">
              <button type="button" aria-pressed={editorView === "write"} onClick={() => setEditorView("write")}>Tulis</button>
              <button type="button" aria-pressed={editorView === "split"} onClick={() => setEditorView("split")}>Split</button>
              <button type="button" aria-pressed={editorView === "preview"} onClick={() => setEditorView("preview")}>Pratinjau</button>
            </div>
            <div className="heading-actions">
              <span className={`tag ${contentOrigin === "ai_suggestion" ? "status-review" : ""}`}>Asal draf: {ORIGIN_LABELS[contentOrigin]}</span>
              <button
                type="button"
                className="button button-secondary"
                onClick={generateAiDraftClick}
                disabled={busyAi || demo || (aiStatus !== null && !aiStatus.configured)}
                title={aiStatus && !aiStatus.configured ? "Isi GEMINI_API_KEY atau OPENAI_API_KEY di .env.local" : "Buat draf awal dari brief menggunakan AI"}
              >
                <Sparkles size={15} aria-hidden="true"/> {busyAi ? "Menulis…" : "Bantu draf awal (AI)"}
              </button>
            </div>
          </div>

          <div className={`editor-panes editor-${editorView}`}>
            {editorView !== "preview" && (
              <label className="field">
                <span className="sr-only">Isi artikel dalam format Markdown</span>
                <textarea
                  className="md-textarea"
                  rows={18}
                  value={content}
                  onChange={(e) => { setContent(e.target.value); if (contentOrigin === "template") setContentOrigin("manual"); }}
                  placeholder={"# Judul Artikel\n\nTulis draf artikel Anda di sini dalam format Markdown...\n\n## Bagian Pertama\n- Poin penting\n- Sumber resmi: [Nama Sumber](https://contoh.id)"}
                />
              </label>
            )}
            {editorView !== "write" && (
              <div className="md-preview-box" aria-label="Pratinjau Markdown">
                <MarkdownPreview source={content}/>
              </div>
            )}
          </div>

          <div className="save-version-bar">
            <label className="field">
              <span>Catatan perubahan versi</span>
              <input value={versionNote} onChange={(e) => setVersionNote(e.target.value)} placeholder="mis. Selesai draf pertama, tambah bagian FAQ"/>
            </label>
            <button type="submit" className="button button-primary"><Save size={15} aria-hidden="true"/> Simpan versi baru</button>
          </div>
        </form>
      )}

      {tab === "facts" && (
        <div className="two-columns">
          <section className="panel">
            <PanelHeading title="Tambah item cek fakta & sumber" note="Catat klaim, angka, harga, atau kutipan yang harus diverifikasi sebelum terbit."/>
            <form className="modal-form" onSubmit={addFactCheck}>
              <label className="field">
                <span>Klaim / data yang dicek</span>
                <input value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="mis. Harga tiket masuk Pantai Indrayanti terbaru" required/>
              </label>
              <label className="field">
                <span>URL sumber resmi (opsional)</span>
                <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://contoh.go.id/info"/>
              </label>
              <label className="field">
                <span>Catatan verifikasi (opsional)</span>
                <input value={factNote} onChange={(e) => setFactNote(e.target.value)} placeholder="mis. Dicek langsung 15 Des 2026"/>
              </label>
              <div className="modal-actions">
                <button type="submit" className="button button-primary"><Plus size={15} aria-hidden="true"/> Tambah cek fakta</button>
              </div>
            </form>
          </section>

          <section className="panel">
            <PanelHeading title="Daftar verifikasi" note={factChecks.length ? `${verifiedFacts} dari ${factChecks.length} sudah terverifikasi.` : "Belum ada item cek fakta."}/>
            {factChecks.length ? (
              <ul className="fact-list">
                {factChecks.map((item) => (
                  <li key={item.id} className="fact-item">
                    <label className="fact-check-label">
                      <input type="checkbox" checked={item.verified} onChange={() => toggleFactCheck(item.id)}/>
                      <div>
                        <strong className={item.verified ? "fact-done" : undefined}>{item.claim}</strong>
                        {item.note && <span className="muted-text">{item.note}</span>}
                        {item.sourceUrl && isSafeHttpUrl(item.sourceUrl) && (
                          <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="fact-link">
                            {item.sourceUrl} <ExternalLink size={12} aria-hidden="true"/>
                          </a>
                        )}
                      </div>
                    </label>
                    <button type="button" className="icon-button row-delete" onClick={() => deleteFactCheck(item.id)} aria-label={`Hapus cek fakta ${item.claim}`}><Trash2 size={16}/></button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Belum ada daftar cek fakta" text="Tambahkan data atau klaim penting agar artikel tetap akurat dan tepercaya."/>
            )}
          </section>
        </div>
      )}

      {tab === "versions" && (
        <div className="two-columns">
          <section className="panel list">
            <div style={{ padding: "14px 0 8px" }}>
              <PanelHeading title="Riwayat versi (immutable)" note="Setiap penyimpanan membuat snapshot baru; versi lama tidak pernah tertimpa."/>
            </div>
            {versions.length ? versions.map((v) => {
              const vWords = countWords(v.content).words;
              const activeVersion = inspectedVersion?.id === v.id;
              return (
                <div className={`list-row ${activeVersion ? "version-selected" : ""}`} key={v.id}>
                  <div className="list-main">
                    <strong>Versi #{v.versionNumber} · {v.note}</strong>
                    <span>{formatDateTime(v.createdAt)} · {STATUS_LABELS[v.status]} · {ORIGIN_LABELS[v.origin]} · {vWords} kata</span>
                  </div>
                  <div className="row-actions" style={{ gap: 6 }}>
                    <button type="button" className="button button-secondary button-compact" onClick={() => setSelectedVersionId(v.id)}>Lihat</button>
                    <button type="button" className="button button-secondary button-compact" onClick={() => loadVersionIntoEditor(v)}><RotateCcw size={14} aria-hidden="true"/> Muat</button>
                  </div>
                </div>
              );
            }) : (
              <EmptyState title="Belum ada versi tersimpan" text="Klik 'Simpan versi baru' di tab Editor Markdown untuk mencatat snapshot pertama."/>
            )}
          </section>

          <section className="panel">
            {inspectedVersion ? (
              <>
                <div className="panel-heading">
                  <div>
                    <h2>Pratinjau Versi #{inspectedVersion.versionNumber}</h2>
                    <p>{inspectedVersion.title} · {formatDateTime(inspectedVersion.createdAt)}</p>
                  </div>
                  <button type="button" className="button button-primary button-compact" onClick={() => loadVersionIntoEditor(inspectedVersion)}>
                    <RotateCcw size={14} aria-hidden="true"/> Muat ke editor
                  </button>
                </div>
                {inspectedVersion.aiMeta && (
                  <p className="footnote" style={{ marginTop: 8 }}>
                    <CheckCircle2 size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }}/>
                    Saran AI: {inspectedVersion.aiMeta.provider}/{inspectedVersion.aiMeta.model} ({inspectedVersion.aiMeta.promptVersion})
                  </p>
                )}
                <div className="md-preview-box" style={{ marginTop: 12 }}>
                  <MarkdownPreview source={inspectedVersion.content}/>
                </div>
              </>
            ) : (
              <EmptyState title="Pilih versi" text="Pilih salah satu versi di sebelah kiri untuk melihat isinya."/>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
