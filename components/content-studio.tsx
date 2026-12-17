"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, Copy, Download, ExternalLink, FileCheck2,
  FileText, History, Plus, RotateCcw, Save, ShieldCheck, Sparkles, Trash2, Wand2
} from "lucide-react";
import { EmptyState, IntegrationRow, PanelHeading } from "@/components/ui";
import { fetchAiStatus, messageOf, requestAiBrief, requestAiDraft, type AiStatus } from "@/lib/api";
import { appendArticleVersion, buildTemplateBrief, countWords, exportArticleMarkdown } from "@/lib/content";
import { INTENT_LABELS, ORIGIN_LABELS, STATUS_LABELS, useLocale } from "@/lib/i18n";
import { parseMarkdown, type InlineToken } from "@/lib/markdown";
import {
  INTENTS, isCalendarDate, isSafeHttpUrl, normalizeTargetUrl, slugify, STATUSES, uid,
  type AiMeta, type Article, type ArticleVersion, type ContentBrief, type ContentOrigin, type FactCheckItem, type Keyword, type Site
} from "@/lib/workspace";

type StudioTab = "brief" | "editor" | "facts" | "versions";
type EditorView = "write" | "split" | "preview";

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
  const { t } = useLocale();
  const blocks = parseMarkdown(source);
  if (!blocks.length) return <p className="muted-text">{t("No draft content yet. Write Markdown on the left to see a live preview.", "Belum ada isi draf. Tulis Markdown di sisi kiri untuk melihat pratinjau.")}</p>;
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
  const { t } = useLocale();
  const [status, setStatus] = useState<AiStatus | null>(null);
  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    fetchAiStatus().then((res) => { if (!cancelled) setStatus(res); }, () => { if (!cancelled) setStatus({ configured: false, provider: null, model: null }); });
    return () => { cancelled = true; };
  }, [demo]);

  if (demo) return <IntegrationRow name={t("AI Provider", "Penyedia AI")} detail={t("Brief & draft assistance (local template briefs still work in demo mode)", "Bantuan brief dan draf (template lokal tetap aktif di mode demo)")} state={t("Demo mode", "Mode demo")}/>;
  if (!status) return <IntegrationRow name={t("AI Provider", "Penyedia AI")} detail={t("Checking GEMINI_API_KEY / OPENAI_API_KEY configuration…", "Memeriksa konfigurasi GEMINI_API_KEY / OPENAI_API_KEY…")} state={t("Checking", "Memeriksa")}/>;
  if (status.configured) {
    return <IntegrationRow name={t("AI Provider", "Penyedia AI")} detail={t(`Active via ${status.provider?.toUpperCase()} (${status.model}). All output is labelled AI suggestion and requires editor approval.`, `Aktif via ${status.provider?.toUpperCase()} (${status.model}). Output selalu berlabel Saran AI dan wajib persetujuan editor.`)} state={t("Connected", "Terhubung")}/>;
  }
  return <IntegrationRow name={t("AI Provider", "Penyedia AI")} detail={t("Optional. Set GEMINI_API_KEY or OPENAI_API_KEY in .env.local. Without an API key, local template briefs work offline.", "Opsional. Isi GEMINI_API_KEY atau OPENAI_API_KEY di .env.local. Tanpa API key, template brief lokal tetap berfungsi penuh.")} state={t("Local mode", "Mode lokal")}/>;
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
  const { locale, intlLocale, t } = useLocale();
  const statusLabels = STATUS_LABELS[locale];
  const intentLabels = INTENT_LABELS[locale];
  const originLabels = ORIGIN_LABELS[locale];
  const formatDateTime = (iso: string) => new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  const matchedKeyword = siteKeywords.find((k) => k.term.trim().toLowerCase() === article.keyword.trim().toLowerCase());
  const [tab, setTab] = useState<StudioTab>(article.content ? "editor" : "brief");
  const [editorView, setEditorView] = useState<EditorView>("split");
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [busyAi, setBusyAi] = useState(false);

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

  const [claim, setClaim] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [factNote, setFactNote] = useState("");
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
    if ((audience.trim() || outlineText.trim()) && !confirm(t("Replace the current brief with a local template?", "Ganti isi brief saat ini dengan template lokal?"))) return;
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
    onSaveArticle({ ...article, brief: generated, updatedAt: new Date().toISOString() }, t("Brief created from local template.", "Brief dibuat dari template lokal."));
  }

  async function generateAiBriefClick() {
    if (demo) return notify(t("AI suggestions are disabled in demo mode. Use the local brief template.", "Saran AI nonaktif di mode demo. Gunakan template brief lokal."));
    if ((audience.trim() || outlineText.trim()) && !confirm(t("Replace the current brief with an AI suggestion? You can edit it afterwards.", "Ganti isi brief saat ini dengan saran AI? Anda tetap bisa mengeditnya."))) return;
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
      onSaveArticle({ ...article, brief: generated, approvedAt: undefined, updatedAt: new Date().toISOString() }, t("AI brief suggestion generated. Review and approve before use.", "Saran brief AI dibuat. Periksa dan setujui sebelum digunakan."));
    } catch (error) {
      notify(messageOf(error));
    } finally {
      setBusyAi(false);
    }
  }

  function saveBrief(approve = false) {
    const approvedAt = approve ? new Date().toISOString() : article.brief?.approvedAt;
    const nextBrief = buildCurrentBrief(approvedAt);
    onSaveArticle({ ...article, brief: nextBrief, updatedAt: new Date().toISOString() }, approve ? t("Brief saved and approved.", "Brief disimpan dan disetujui.") : t("Content brief saved.", "Brief konten disimpan."));
  }

  async function generateAiDraftClick() {
    if (demo) return notify(t("AI suggestions are disabled in demo mode. You can still write Markdown manually.", "Saran AI nonaktif di mode demo. Anda tetap bisa menulis Markdown secara manual."));
    if (content.trim() && !confirm(t("Replace editor content with an AI first draft? Previous saved versions remain safe in Version History.", "Ganti isi editor dengan draf awal saran AI? Versi sebelumnya yang sudah disimpan tetap aman di Riwayat Versi."))) return;
    const brief = buildCurrentBrief();
    if (!brief.outline.length) return notify(t("Create or enter an outline in the Content Brief tab first.", "Buat atau isi outline di tab Brief Konten terlebih dahulu."));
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
          note: `AI first draft (${result.aiMeta.provider}/${result.aiMeta.model})`,
          status: status === "Idea" ? "Draft" : status,
          origin: "ai_suggestion",
          aiMeta: result.aiMeta,
        },
      );
      if (status === "Idea") setStatus("Draft");
      onSaveArticle(updated, t("AI first draft created and logged in Version History. Human review required.", "Draf awal saran AI dibuat & dicatat di Riwayat Versi. Wajib review manusia."));
    } catch (error) {
      notify(messageOf(error));
    } finally {
      setBusyAi(false);
    }
  }

  function checkReadyOrPublish(nextStatus: Article["status"]): boolean {
    if (nextStatus !== "Ready" && nextStatus !== "Published") return true;
    const warnings: string[] = [];
    if (needsApproval) warnings.push(t("unapproved AI content/brief", "masih ada konten/brief saran AI yang belum disetujui editor"));
    if (unverifiedFacts > 0) warnings.push(t(`${unverifiedFacts} unverified fact-check item(s)`, `${unverifiedFacts} item cek fakta belum terverifikasi`));
    if (!warnings.length) return true;
    return confirm(t(`Warning: ${warnings.join(" and ")}. Change status to "${statusLabels[nextStatus]}" anyway?`, `Perhatian: ${warnings.join(" dan ")}. Tetap ubah status ke "${statusLabels[nextStatus]}"?`));
  }

  function handleStatusChange(nextStatus: Article["status"]) {
    if (!checkReadyOrPublish(nextStatus)) return;
    setStatus(nextStatus);
    onSaveArticle({ ...article, status: nextStatus, updatedAt: new Date().toISOString() }, t(`Status changed to ${statusLabels[nextStatus]}.`, `Status diubah ke ${statusLabels[nextStatus]}.`));
  }

  function saveNewVersion(e?: FormEvent) {
    e?.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return notify(t("Article title cannot be empty.", "Judul artikel tidak boleh kosong."));
    if (!isCalendarDate(dueDate)) return notify(t("Invalid target date.", "Tanggal target tidak valid."));
    const normalizedUrl = normalizeTargetUrl(targetUrl);
    if (normalizedUrl === null) return notify(t("Invalid target URL. Use a path like /my-article or an https:// URL.", "URL target tidak valid. Gunakan path seperti /artikel-saya atau URL https://."));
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
      note: versionNote.trim() || t("Saved draft revision", "Simpan perubahan draf"),
      status,
      origin: contentOrigin,
      aiMeta: contentAiMeta,
    });
    setVersionNote("");
    onSaveArticle(next, t(`Version #${next.versions?.[0]?.versionNumber ?? 1} saved.`, `Versi #${next.versions?.[0]?.versionNumber ?? 1} berhasil disimpan.`));
  }

  function approveArticle() {
    const now = new Date().toISOString();
    const nextBrief = article.brief ? { ...article.brief, approvedAt: article.brief.approvedAt ?? now } : undefined;
    onSaveArticle({ ...article, brief: nextBrief, approvedAt: now, updatedAt: now }, t("Article marked as reviewed & approved by editor.", "Artikel ditandai sudah direview & disetujui editor."));
  }

  function addFactCheck(e: FormEvent) {
    e.preventDefault();
    if (!claim.trim()) return notify(t("Enter the claim or data point to verify.", "Isi klaim atau data yang perlu diverifikasi."));
    if (sourceUrl.trim() && !isSafeHttpUrl(sourceUrl)) return notify(t("Source URL must start with http:// or https://.", "URL sumber harus diawali http:// atau https://."));
    const item: FactCheckItem = { id: uid("fact"), claim: claim.trim(), sourceUrl: sourceUrl.trim(), verified: false, note: factNote.trim() };
    setClaim(""); setSourceUrl(""); setFactNote("");
    onSaveArticle({ ...article, factChecks: [item, ...factChecks], updatedAt: new Date().toISOString() }, t("Fact-check item added.", "Item cek fakta ditambahkan."));
  }

  function toggleFactCheck(id: string) {
    onSaveArticle({ ...article, factChecks: factChecks.map((f) => f.id === id ? { ...f, verified: !f.verified } : f), updatedAt: new Date().toISOString() }, t("Fact-check updated.", "Status cek fakta diperbarui."));
  }

  function deleteFactCheck(id: string) {
    onSaveArticle({ ...article, factChecks: factChecks.filter((f) => f.id !== id), updatedAt: new Date().toISOString() }, t("Fact-check item deleted.", "Item cek fakta dihapus."));
  }

  function loadVersionIntoEditor(version: ArticleVersion) {
    if (content !== version.content && !confirm(t(`Load Version #${version.versionNumber} into the editor? Earlier snapshots remain immutable until you save a new version.`, `Muat isi Versi #${version.versionNumber} ke editor? Riwayat versi lama tetap tidak berubah sampai Anda menyimpan versi baru.`))) return;
    setTitle(version.title);
    setContent(version.content);
    setContentOrigin(version.origin);
    setContentAiMeta(version.aiMeta);
    setVersionNote(t(`Restored from Version #${version.versionNumber}`, `Dipulihkan dari Versi #${version.versionNumber}`));
    setTab("editor");
    notify(t(`Version #${version.versionNumber} loaded into editor. Click "Save new version" to record it.`, `Versi #${version.versionNumber} dimuat ke editor. Klik "Simpan versi baru" untuk mencatatnya.`));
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
    notify(t(`Article exported as ${filename}.`, `Artikel diekspor sebagai ${filename}.`));
  }

  async function copyMarkdown() {
    const { markdown } = exportArticleMarkdown(currentSnapshot(), site);
    try {
      await navigator.clipboard.writeText(markdown);
      notify(t("Markdown (with frontmatter) copied to clipboard.", "Markdown (dengan frontmatter) disalin ke clipboard."));
    } catch {
      notify(t("Failed to copy to clipboard. Use Export .md instead.", "Gagal menyalin ke clipboard. Gunakan tombol Ekspor .md."));
    }
  }

  const inspectedVersion = versions.find((v) => v.id === selectedVersionId) ?? versions[0] ?? null;

  return (
    <div className="studio">
      <div className="studio-top">
        <button type="button" className="button button-secondary" onClick={onBack}><ArrowLeft size={16} aria-hidden="true"/> {t("All content", "Semua konten")}</button>
        <div className="heading-actions">
          <select className={`status-select status status-${status.toLowerCase()}`} value={status} onChange={(e) => handleStatusChange(e.target.value as Article["status"])} aria-label={t("Article status", "Status artikel")}>
            {STATUSES.map((s) => <option key={s} value={s}>{statusLabels[s]}</option>)}
          </select>
          {article.approvedAt ? (
            <span className="tag tag-good"><ShieldCheck size={14} aria-hidden="true"/> {t("Editor approved", "Disetujui editor")}</span>
          ) : (
            <button type="button" className="button button-secondary" onClick={approveArticle}><ShieldCheck size={15} aria-hidden="true"/> {t("Mark approved", "Tandai disetujui")}</button>
          )}
          <button type="button" className="button button-secondary" onClick={copyMarkdown}><Copy size={15} aria-hidden="true"/> {t("Copy MD", "Salin MD")}</button>
          <button type="button" className="button button-primary" onClick={downloadMarkdown}><Download size={15} aria-hidden="true"/> {t("Export .md", "Ekspor .md")}</button>
        </div>
      </div>

      <div className="studio-header">
        <h1>{title || article.title}</h1>
        <p className="muted-text">
          {site.domain}{targetUrl ? targetUrl : `/${slug || slugify(title)}`} · {stats.words} {t("words", "kata")}{stats.minutes ? t(` (~${stats.minutes} min read)`, ` (~${stats.minutes} menit baca)`) : ""} · {versions.length} {t("saved versions", "versi tersimpan")}
          {article.approvedAt && ` · ${t("Approved", "Disetujui")} ${formatDateTime(article.approvedAt)}`}
        </p>
      </div>

      {hasAiDraft && (
        <div className="notice" role="status">
          <AlertTriangle size={18} aria-hidden="true"/>
          <div>
            <strong>{article.approvedAt ? t("AI-assisted article (editor approved)", "Artikel berbantuan AI (sudah disetujui editor)") : t("Contains AI suggestions — human review required", "Mengandung saran AI — wajib review manusia")}</strong>
            <span>
              {contentAiMeta
                ? t(`Draft generated with ${contentAiMeta.provider}/${contentAiMeta.model} (${contentAiMeta.promptVersion}, ${formatDateTime(contentAiMeta.generatedAt)}). `, `Draf dibuat dengan ${contentAiMeta.provider}/${contentAiMeta.model} (${contentAiMeta.promptVersion}, ${formatDateTime(contentAiMeta.generatedAt)}). `)
                : briefAiMeta
                  ? t(`Brief generated with ${briefAiMeta.provider}/${briefAiMeta.model} (${briefAiMeta.promptVersion}, ${formatDateTime(briefAiMeta.generatedAt)}). `, `Brief dibuat dengan ${briefAiMeta.provider}/${briefAiMeta.model} (${briefAiMeta.promptVersion}, ${formatDateTime(briefAiMeta.generatedAt)}). `)
                  : ""}
              {t("AI never publishes automatically. Verify facts before publishing to your CMS.", "AI tidak pernah menerbitkan artikel otomatis. Verifikasi fakta sebelum dipublikasikan ke CMS Anda.")}
            </span>
          </div>
          {!article.approvedAt && <button type="button" className="button button-secondary" onClick={approveArticle}>{t("Approve after review", "Setujui setelah review")}</button>}
        </div>
      )}

      <div className="subtab-bar">
        <div className="segmented" role="tablist" aria-label={t("Content Studio sections", "Bagian Content Studio")}>
          <button type="button" role="tab" aria-selected={tab === "brief"} onClick={() => setTab("brief")}><FileText size={14} aria-hidden="true"/> {t("Content Brief", "Brief Konten")}</button>
          <button type="button" role="tab" aria-selected={tab === "editor"} onClick={() => setTab("editor")}><Wand2 size={14} aria-hidden="true"/> {t("Markdown Editor", "Editor Markdown")}</button>
          <button type="button" role="tab" aria-selected={tab === "facts"} onClick={() => setTab("facts")}><FileCheck2 size={14} aria-hidden="true"/> {t("Fact-Check", "Cek Fakta")} ({verifiedFacts}/{factChecks.length})</button>
          <button type="button" role="tab" aria-selected={tab === "versions"} onClick={() => setTab("versions")}><History size={14} aria-hidden="true"/> {t("Version History", "Riwayat Versi")} ({versions.length})</button>
        </div>
      </div>

      {tab === "brief" && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{t("Content Brief", "Brief Konten")}</h2>
              <p>
                {t("Source:", "Sumber:")} <span className={`tag ${briefOrigin === "ai_suggestion" ? "status-review" : ""}`}>{originLabels[briefOrigin]}</span>
                {article.brief?.approvedAt && <> · <span className="tag tag-good">{t("Brief approved", "Brief disetujui")}</span></>}
              </p>
            </div>
            <div className="heading-actions">
              <button type="button" className="button button-secondary" onClick={generateTemplateBrief}><FileText size={15} aria-hidden="true"/> {t("Local template", "Template lokal")}</button>
              <button
                type="button"
                className="button button-secondary"
                onClick={generateAiBriefClick}
                disabled={busyAi || demo || (aiStatus !== null && !aiStatus.configured)}
                title={aiStatus && !aiStatus.configured ? t("Set GEMINI_API_KEY or OPENAI_API_KEY in .env.local", "Isi GEMINI_API_KEY atau OPENAI_API_KEY di .env.local") : t("Generate AI brief suggestion", "Buat saran brief menggunakan AI")}
              >
                <Sparkles size={15} aria-hidden="true"/> {busyAi ? t("Generating…", "Menyusun…") : t("AI brief suggestion", "Saran brief AI")}
              </button>
            </div>
          </div>

          <div className="brief-grid">
            <label className="field">
              <span>{t("Target audience", "Target pembaca")}</span>
              <input value={audience} onChange={(e) => { setAudience(e.target.value); setBriefOrigin("manual"); }} placeholder={t("e.g. First-time travelers planning a weekend trip", "mis. Wisatawan keluarga yang baru pertama kali ke Gunungkidul")}/>
            </label>
            <label className="field">
              <span>{t("Search intent", "Maksud pencarian")}</span>
              <select value={searchIntent} onChange={(e) => setSearchIntent(e.target.value as Keyword["intent"])}>
                {INTENTS.map((i) => <option key={i} value={i}>{intentLabels[i]}</option>)}
              </select>
            </label>
            <label className="field brief-full">
              <span>{t("Angle / unique value", "Sudut pandang / nilai tambah artikel")}</span>
              <input value={angle} onChange={(e) => { setAngle(e.target.value); setBriefOrigin("manual"); }} placeholder={t("What makes this article more helpful than existing search results?", "Apa yang membuat artikel ini lebih berguna daripada hasil pencarian lain?")}/>
            </label>
            <label className="field brief-full">
              <span>{t("Heading outline (1 line per section)", "Outline heading (1 baris = 1 bagian)")}</span>
              <textarea rows={6} value={outlineText} onChange={(e) => { setOutlineText(e.target.value); setBriefOrigin("manual"); }} placeholder={"H1: Main Title\nH2: Quick summary\nH2: Practical steps\nH2: FAQ"}/>
            </label>
            <label className="field">
              <span>{t("Secondary keywords (1 per line)", "Keyword pendukung (1 per baris)")}</span>
              <textarea rows={4} value={secondaryText} onChange={(e) => setSecondaryText(e.target.value)} placeholder={"secondary keyword 1\nsecondary keyword 2"}/>
            </label>
            <label className="field">
              <span>{t("Internal link ideas (1 per line)", "Saran internal link (1 per baris)")}</span>
              <textarea rows={4} value={linksText} onChange={(e) => setLinksText(e.target.value)} placeholder={t("Related article title → /article-url", "Judul artikel terkait → /url-artikel")}/>
            </label>
            <label className="field brief-full">
              <span>{t("Research notes & fact constraints", "Catatan riset & batasan fakta")}</span>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("List official sources to verify, original photos needed, etc.", "Catat sumber resmi yang harus dicek, foto asli yang perlu diambil, dll.")}/>
            </label>
          </div>

          <div className="modal-actions" style={{ marginTop: 16 }}>
            <button type="button" className="button button-secondary" onClick={() => saveBrief(false)}><Save size={15} aria-hidden="true"/> {t("Save brief", "Simpan brief")}</button>
            <button type="button" className="button button-primary" onClick={() => saveBrief(true)}><Check size={15} aria-hidden="true"/> {t("Save & approve brief", "Simpan & setujui brief")}</button>
          </div>
        </section>
      )}

      {tab === "editor" && (
        <form className="panel" onSubmit={saveNewVersion}>
          <div className="meta-grid">
            <label className="field">
              <span>{t("Article title", "Judul artikel")}</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required/>
            </label>
            <label className="field">
              <span>{t("Primary keyword", "Keyword utama")}</span>
              <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={t("e.g. family beach guide", "mis. wisata pantai gunungkidul")}/>
            </label>
            <label className="field">
              <span>Slug</span>
              <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="article-slug"/>
            </label>
            <label className="field">
              <span>{t("Target URL", "URL target")}</span>
              <input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="/article-slug"/>
            </label>
            <label className="field">
              <span>{t("Target date", "Tanggal target")}</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} max="9999-12-31" required/>
            </label>
          </div>

          <div className="editor-toolbar">
            <div className="segmented" role="group" aria-label={t("Editor view mode", "Mode tampilan editor")}>
              <button type="button" aria-pressed={editorView === "write"} onClick={() => setEditorView("write")}>{t("Write", "Tulis")}</button>
              <button type="button" aria-pressed={editorView === "split"} onClick={() => setEditorView("split")}>{t("Split", "Split")}</button>
              <button type="button" aria-pressed={editorView === "preview"} onClick={() => setEditorView("preview")}>{t("Preview", "Pratinjau")}</button>
            </div>
            <div className="heading-actions">
              <span className={`tag ${contentOrigin === "ai_suggestion" ? "status-review" : ""}`}>{t("Draft origin:", "Asal draf:")} {originLabels[contentOrigin]}</span>
              <button
                type="button"
                className="button button-secondary"
                onClick={generateAiDraftClick}
                disabled={busyAi || demo || (aiStatus !== null && !aiStatus.configured)}
                title={aiStatus && !aiStatus.configured ? t("Set GEMINI_API_KEY or OPENAI_API_KEY in .env.local", "Isi GEMINI_API_KEY atau OPENAI_API_KEY di .env.local") : t("Generate AI first draft from brief", "Buat draf awal dari brief menggunakan AI")}
              >
                <Sparkles size={15} aria-hidden="true"/> {busyAi ? t("Drafting…", "Menulis…") : t("AI first draft", "Bantu draf awal (AI)")}
              </button>
            </div>
          </div>

          <div className={`editor-panes editor-${editorView}`}>
            {editorView !== "preview" && (
              <label className="field">
                <span className="sr-only">{t("Article content in Markdown", "Isi artikel dalam format Markdown")}</span>
                <textarea
                  className="md-textarea"
                  rows={18}
                  value={content}
                  onChange={(e) => { setContent(e.target.value); if (contentOrigin === "template") setContentOrigin("manual"); }}
                  placeholder={t("# Article Title\n\nWrite your Markdown draft here...\n\n## First Section\n- Key takeaway\n- Official source: [Source Name](https://example.org)", "# Judul Artikel\n\nTulis draf artikel Anda di sini dalam format Markdown...\n\n## Bagian Pertama\n- Poin penting\n- Sumber resmi: [Nama Sumber](https://contoh.id)")}
                />
              </label>
            )}
            {editorView !== "write" && (
              <div className="md-preview-box" aria-label={t("Markdown preview", "Pratinjau Markdown")}>
                <MarkdownPreview source={content}/>
              </div>
            )}
          </div>

          <div className="save-version-bar">
            <label className="field">
              <span>{t("Version change note", "Catatan perubahan versi")}</span>
              <input value={versionNote} onChange={(e) => setVersionNote(e.target.value)} placeholder={t("e.g. Completed first draft and added FAQ", "mis. Selesai draf pertama, tambah bagian FAQ")}/>
            </label>
            <button type="submit" className="button button-primary"><Save size={15} aria-hidden="true"/> {t("Save new version", "Simpan versi baru")}</button>
          </div>
        </form>
      )}

      {tab === "facts" && (
        <div className="two-columns">
          <section className="panel">
            <PanelHeading title={t("Add fact-check & source item", "Tambah item cek fakta & sumber")} note={t("Track claims, prices, dates, or quotes that must be verified before publishing.", "Catat klaim, angka, harga, atau kutipan yang harus diverifikasi sebelum terbit.")}/>
            <form className="modal-form" onSubmit={addFactCheck}>
              <label className="field">
                <span>{t("Claim / data point to verify", "Klaim / data yang dicek")}</span>
                <input value={claim} onChange={(e) => setClaim(e.target.value)} placeholder={t("e.g. Official entry fee and opening hours", "mis. Harga tiket masuk Pantai Indrayanti terbaru")} required/>
              </label>
              <label className="field">
                <span>{t("Official source URL (optional)", "URL sumber resmi (opsional)")}</span>
                <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://example.gov/info"/>
              </label>
              <label className="field">
                <span>{t("Verification note (optional)", "Catatan verifikasi (opsional)")}</span>
                <input value={factNote} onChange={(e) => setFactNote(e.target.value)} placeholder={t("e.g. Verified on Dec 15, 2026", "mis. Dicek langsung 15 Des 2026")}/>
              </label>
              <div className="modal-actions">
                <button type="submit" className="button button-primary"><Plus size={15} aria-hidden="true"/> {t("Add fact-check", "Tambah cek fakta")}</button>
              </div>
            </form>
          </section>

          <section className="panel">
            <PanelHeading title={t("Verification checklist", "Daftar verifikasi")} note={factChecks.length ? t(`${verifiedFacts} of ${factChecks.length} verified.`, `${verifiedFacts} dari ${factChecks.length} sudah terverifikasi.`) : t("No fact-check items yet.", "Belum ada item cek fakta.")}/>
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
                    <button type="button" className="icon-button row-delete" onClick={() => deleteFactCheck(item.id)} aria-label={`${t("Delete fact-check", "Hapus cek fakta")} ${item.claim}`}><Trash2 size={16}/></button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t("No fact-checks yet", "Belum ada daftar cek fakta")} text={t("Add key facts and citations so your article stays accurate and trustworthy.", "Tambahkan data atau klaim penting agar artikel tetap akurat dan tepercaya.")}/>
            )}
          </section>
        </div>
      )}

      {tab === "versions" && (
        <div className="two-columns">
          <section className="panel list">
            <div style={{ padding: "14px 0 8px" }}>
              <PanelHeading title={t("Version history (immutable)", "Riwayat versi (immutable)")} note={t("Every explicit save appends a new snapshot; older versions are never overwritten.", "Setiap penyimpanan membuat snapshot baru; versi lama tidak pernah tertimpa.")}/>
            </div>
            {versions.length ? versions.map((v) => {
              const vWords = countWords(v.content).words;
              const activeVersion = inspectedVersion?.id === v.id;
              return (
                <div className={`list-row ${activeVersion ? "version-selected" : ""}`} key={v.id}>
                  <div className="list-main">
                    <strong>{t("Version", "Versi")} #{v.versionNumber} · {v.note}</strong>
                    <span>{formatDateTime(v.createdAt)} · {statusLabels[v.status]} · {originLabels[v.origin]} · {vWords} {t("words", "kata")}</span>
                  </div>
                  <div className="row-actions" style={{ gap: 6 }}>
                    <button type="button" className="button button-secondary button-compact" onClick={() => setSelectedVersionId(v.id)}>{t("View", "Lihat")}</button>
                    <button type="button" className="button button-secondary button-compact" onClick={() => loadVersionIntoEditor(v)}><RotateCcw size={14} aria-hidden="true"/> {t("Load", "Muat")}</button>
                  </div>
                </div>
              );
            }) : (
              <EmptyState title={t("No saved versions yet", "Belum ada versi tersimpan")} text={t('Click "Save new version" in the Markdown Editor tab to record your first snapshot.', "Klik 'Simpan versi baru' di tab Editor Markdown untuk mencatat snapshot pertama.")}/>
            )}
          </section>

          <section className="panel">
            {inspectedVersion ? (
              <>
                <div className="panel-heading">
                  <div>
                    <h2>{t("Preview Version", "Pratinjau Versi")} #{inspectedVersion.versionNumber}</h2>
                    <p>{inspectedVersion.title} · {formatDateTime(inspectedVersion.createdAt)}</p>
                  </div>
                  <button type="button" className="button button-primary button-compact" onClick={() => loadVersionIntoEditor(inspectedVersion)}>
                    <RotateCcw size={14} aria-hidden="true"/> {t("Load into editor", "Muat ke editor")}
                  </button>
                </div>
                {inspectedVersion.aiMeta && (
                  <p className="footnote" style={{ marginTop: 8 }}>
                    <CheckCircle2 size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }}/>
                    {t("AI suggestion:", "Saran AI:")} {inspectedVersion.aiMeta.provider}/{inspectedVersion.aiMeta.model} ({inspectedVersion.aiMeta.promptVersion})
                  </p>
                )}
                <div className="md-preview-box" style={{ marginTop: 12 }}>
                  <MarkdownPreview source={inspectedVersion.content}/>
                </div>
              </>
            ) : (
              <EmptyState title={t("Select a version", "Pilih versi")} text={t("Choose a version on the left to inspect its contents.", "Pilih salah satu versi di sebelah kiri untuk melihat isinya.")}/>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
