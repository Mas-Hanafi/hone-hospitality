"use client";

import { useState } from "react";
import { AlertTriangle, Check, FilePlus2, FolderKanban, Link2, Pencil, Sparkles, Trash2 } from "lucide-react";
import { EmptyState, PanelHeading } from "@/components/ui";
import { buildUrlMap, suggestKeywordClusters, type ClusterSuggestion } from "@/lib/content";
import { INTENT_LABELS, PRIORITY_LABELS, useLocale } from "@/lib/i18n";
import type { Article, Keyword } from "@/lib/workspace";

type Tab = "list" | "clusters" | "urlmap";

export function KeywordIntelligence({
  keywords,
  articles,
  onEditKeyword,
  onDeleteKeyword,
  onApplyClusters,
  onCreateArticleFromKeyword,
  onOpenArticle,
}: {
  keywords: Keyword[];
  articles: Article[];
  onEditKeyword: (keyword: Keyword) => void;
  onDeleteKeyword: (keyword: Keyword) => void;
  onApplyClusters: (updates: { keywordId: string; cluster: string }[]) => void;
  onCreateArticleFromKeyword: (seed: { title: string; keyword: string; intent: Keyword["intent"]; cluster: string; targetUrl?: string }) => void;
  onOpenArticle: (article: Article) => void;
}) {
  const { locale, t } = useLocale();
  const intentLabels = INTENT_LABELS[locale];
  const priorityLabels = PRIORITY_LABELS[locale];
  const uncategorizedLabel = t("Uncategorized", "Tanpa topik");

  const [tab, setTab] = useState<Tab>("list");
  const [suggestions, setSuggestions] = useState<ClusterSuggestion[] | null>(null);

  const urlMap = buildUrlMap(keywords, articles);

  const clusterGroups = [...keywords.reduce((map, k) => {
    const name = k.cluster && k.cluster !== "Uncategorized" ? k.cluster : uncategorizedLabel;
    const list = map.get(name) ?? [];
    list.push(k);
    map.set(name, list);
    return map;
  }, new Map<string, Keyword[]>()).entries()].sort(([a, listA], [b, listB]) => {
    if (a === uncategorizedLabel) return 1;
    if (b === uncategorizedLabel) return -1;
    return listB.length - listA.length || a.localeCompare(b);
  });

  function runAutoCluster(includeCategorized: boolean) {
    setSuggestions(suggestKeywordClusters(keywords, includeCategorized));
  }

  function applySuggestions() {
    if (!suggestions?.length) return;
    onApplyClusters(suggestions.map((s) => ({ keywordId: s.keywordId, cluster: s.suggestedCluster })));
    setSuggestions(null);
  }

  return <>
    <div className="subtab-bar">
      <div className="segmented" role="tablist" aria-label={t("Keyword views", "Tampilan keyword")}>
        <button type="button" role="tab" aria-selected={tab === "list"} onClick={() => setTab("list")}>{t("List", "Daftar")} ({keywords.length})</button>
        <button type="button" role="tab" aria-selected={tab === "clusters"} onClick={() => setTab("clusters")}>{t("Clusters", "Cluster")} ({clusterGroups.length})</button>
        <button type="button" role="tab" aria-selected={tab === "urlmap"} onClick={() => setTab("urlmap")}>
          {t("URL Map", "Peta URL")} ({urlMap.entries.length}){urlMap.warnings.length > 0 && ` · ${urlMap.warnings.length} ${t("warnings", "peringatan")}`}
        </button>
      </div>
      {tab === "clusters" && keywords.length > 1 && (
        <div className="heading-actions">
          <button type="button" className="button button-secondary" onClick={() => runAutoCluster(false)}>
            <Sparkles size={15} aria-hidden="true"/> {t("Suggest clusters (uncategorized)", "Sarankan cluster (yang belum bertopik)")}
          </button>
          <button type="button" className="button button-secondary" onClick={() => runAutoCluster(true)}>
            <FolderKanban size={15} aria-hidden="true"/> {t("Check all keywords", "Cek semua keyword")}
          </button>
        </div>
      )}
    </div>

    {tab === "list" && (
      <section className="panel">
        {keywords.length ? (
          <div className="table-wrap">
            <table className="keyword-table">
              <thead>
                <tr>
                  <th>{t("Keyword", "Keyword")}</th>
                  <th>{t("Search intent", "Maksud pencarian")}</th>
                  <th>{t("Topic / Cluster", "Topik / Cluster")}</th>
                  <th>{t("Target URL", "URL target")}</th>
                  <th>{t("Priority", "Prioritas")}</th>
                  <th><span className="sr-only">{t("Actions", "Tindakan")}</span></th>
                </tr>
              </thead>
              <tbody>
                {keywords.map((k) => (
                  <tr key={k.id}>
                    <td><strong>{k.term}</strong></td>
                    <td>{intentLabels[k.intent]}</td>
                    <td>{k.cluster === "Uncategorized" ? uncategorizedLabel : k.cluster}</td>
                    <td>{k.targetUrl ? <code className="url-chip">{k.targetUrl}</code> : <span className="muted-text">{t("Unmapped", "Belum dipetakan")}</span>}</td>
                    <td><span className={`priority-${k.priority.toLowerCase()}`}>{priorityLabels[k.priority]}</span></td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => onCreateArticleFromKeyword({ title: k.term[0].toUpperCase() + k.term.slice(1), keyword: k.term, intent: k.intent, cluster: k.cluster, targetUrl: k.targetUrl })}
                          title={t("Create article & brief from this keyword", "Buat artikel & brief dari keyword ini")}
                          aria-label={`${t("Create article from", "Buat artikel dari")} ${k.term}`}
                        >
                          <FilePlus2 size={16}/>
                        </button>
                        <button type="button" className="icon-button" onClick={() => onEditKeyword(k)} title={t("Edit keyword", "Ubah keyword")} aria-label={`${t("Edit", "Ubah")} ${k.term}`}><Pencil size={16}/></button>
                        <button type="button" className="icon-button row-delete" onClick={() => onDeleteKeyword(k)} title={t("Delete keyword", "Hapus keyword")} aria-label={`${t("Delete", "Hapus")} ${k.term}`}><Trash2 size={16}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title={t("No keywords yet", "Belum ada keyword")} text={t("Fill in the form above, or import a CSV with Keyword, Intent, Cluster, Priority, and Target URL columns.", "Isi formulir di atas, atau impor CSV dengan kolom Keyword, Intent, Cluster, Priority, dan Target URL.")}/>
        )}
      </section>
    )}

    {tab === "clusters" && <>
      {suggestions !== null && (
        <section className="panel cluster-preview" aria-live="polite">
          <PanelHeading
            title={t("Local clustering suggestions (rule-based)", "Saran pengelompokan lokal (aturan kata kunci)")}
            note={suggestions.length ? t(`${suggestions.length} keywords can be grouped. Review before applying.`, `${suggestions.length} keyword bisa dikelompokkan. Periksa dulu sebelum diterapkan.`) : t("No new shared-token clusters found.", "Tidak ada pengelompokan baru yang ditemukan dari kata kunci yang sama.")}
          />
          {suggestions.length > 0 && (
            <>
              <div className="table-wrap" style={{ marginTop: 12 }}>
                <table>
                  <thead><tr><th>Keyword</th><th>{t("Current topic", "Topik saat ini")}</th><th>{t("Suggested cluster", "Saran cluster")}</th><th>{t("Matched token", "Kata penghubung")}</th></tr></thead>
                  <tbody>
                    {suggestions.map((s) => (
                      <tr key={s.keywordId}>
                        <td><strong>{s.term}</strong></td>
                        <td>{s.currentCluster === "Uncategorized" ? uncategorizedLabel : s.currentCluster}</td>
                        <td><span className="tag tag-good">{s.suggestedCluster}</span></td>
                        <td><code>{s.matchedToken}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="modal-actions" style={{ marginTop: 14 }}>
                <button type="button" className="button button-secondary" onClick={() => setSuggestions(null)}>{t("Cancel", "Batal")}</button>
                <button type="button" className="button button-primary" onClick={applySuggestions}><Check size={15} aria-hidden="true"/> {t(`Apply ${suggestions.length} suggestions`, `Terapkan ${suggestions.length} saran`)}</button>
              </div>
            </>
          )}
          {!suggestions.length && (
            <div className="modal-actions" style={{ marginTop: 10 }}>
              <button type="button" className="button button-secondary" onClick={() => setSuggestions(null)}>{t("Close", "Tutup")}</button>
            </div>
          )}
        </section>
      )}

      {clusterGroups.length ? (
        <div className="cluster-grid">
          {clusterGroups.map(([name, items]) => {
            const lead = items.find((k) => k.priority === "High") ?? items[0];
            const mappedUrls = [...new Set(items.map((k) => k.targetUrl).filter(Boolean))];
            return (
              <section className="panel cluster-card" key={name}>
                <div className="panel-heading">
                  <div>
                    <h2>{name}</h2>
                    <p>{items.length} {t("keywords", "keyword")} · {mappedUrls.length} {t("target URLs", "URL target")}</p>
                  </div>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => onCreateArticleFromKeyword({
                      title: name === uncategorizedLabel ? lead.term : t(`${name} Guide`, `Panduan ${name}`),
                      keyword: lead.term,
                      intent: lead.intent,
                      cluster: name === uncategorizedLabel ? "Uncategorized" : name,
                      targetUrl: lead.targetUrl,
                    })}
                  >
                    <FilePlus2 size={15} aria-hidden="true"/> {t("Create brief", "Buat brief")}
                  </button>
                </div>
                <ul className="cluster-terms">
                  {items.map((k) => (
                    <li key={k.id}>
                      <span><strong>{k.term}</strong> <small className="muted-text">· {intentLabels[k.intent]}</small></span>
                      <span className={`priority-${k.priority.toLowerCase()}`}>{priorityLabels[k.priority]}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <section className="panel"><EmptyState title={t("No clusters yet", "Belum ada cluster")} text={t("Add keywords first to start grouping topics.", "Tambahkan keyword dulu untuk mulai mengelompokkan topik.")}/></section>
      )}
    </>}

    {tab === "urlmap" && <>
      {urlMap.warnings.length > 0 && (
        <div className="notice" role="alert">
          <AlertTriangle size={18} aria-hidden="true"/>
          <div>
            <strong>{t(`${urlMap.warnings.length} potential cannibalization warning${urlMap.warnings.length > 1 ? "s" : ""}`, `${urlMap.warnings.length} potensi kanibalisasi ditemukan`)}</strong>
            {urlMap.warnings.map((w, idx) => (
              <span key={`${w.type}-${idx}`}>{w.message} ({w.items.join(" · ")})</span>
            ))}
          </div>
        </div>
      )}

      <section className="panel">
        <PanelHeading title={t("Keyword → URL Map", "Peta Keyword → URL")} note={t("Ideally each URL targets one primary search intent so your pages do not compete with each other.", "Satu halaman idealnya memiliki satu maksud pencarian utama agar artikel tidak saling bersaing.")}/>
        {urlMap.entries.length ? (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>{t("Target URL", "URL Target")}</th>
                  <th>{t("Mapped Keywords", "Keyword Terpetakan")}</th>
                  <th>{t("Linked Articles", "Artikel Terkait")}</th>
                  <th>{t("Intent", "Maksud")}</th>
                </tr>
              </thead>
              <tbody>
                {urlMap.entries.map((entry) => (
                  <tr key={entry.url}>
                    <td><code className="url-chip"><Link2 size={13} aria-hidden="true"/> {entry.url}</code></td>
                    <td>
                      {entry.keywords.length ? (
                        <div className="chip-list">
                          {entry.keywords.map((k) => <span key={k.id} className="tag">{k.term}</span>)}
                        </div>
                      ) : <span className="muted-text">{t("No keywords yet", "Belum ada keyword")}</span>}
                    </td>
                    <td>
                      {entry.articles.length ? (
                        <div className="chip-list">
                          {entry.articles.map((a) => (
                            <button key={a.id} type="button" className="link-inline" onClick={() => onOpenArticle(a)}>{a.title}</button>
                          ))}
                        </div>
                      ) : <span className="muted-text">{t("No articles yet", "Belum ada artikel")}</span>}
                    </td>
                    <td>{entry.intents.length ? entry.intents.map((i) => intentLabels[i]).join(", ") : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title={t("No mapped URLs yet", "Belum ada URL yang dipetakan")} text={t("Set a target URL when adding/editing keywords or inside Content Studio.", "Isi kolom URL target saat menambah/mengubah keyword atau di Content Studio artikel.")}/>
        )}
      </section>

      {(urlMap.unmappedKeywords.length > 0 || urlMap.unmappedArticles.length > 0) && (
        <div className="two-columns" style={{ marginTop: 16 }}>
          <section className="panel">
            <PanelHeading title={t("Unmapped keywords", "Keyword belum dipetakan")} note={t(`${urlMap.unmappedKeywords.length} keywords have no target URL yet.`, `${urlMap.unmappedKeywords.length} keyword belum punya URL target.`)}/>
            {urlMap.unmappedKeywords.length ? (
              <ul className="cluster-terms">
                {urlMap.unmappedKeywords.slice(0, 12).map((k) => (
                  <li key={k.id}>
                    <span><strong>{k.term}</strong></span>
                    <button type="button" className="button button-secondary button-compact" onClick={() => onEditKeyword(k)}>{t("Set URL", "Atur URL")}</button>
                  </li>
                ))}
              </ul>
            ) : <p className="quiet">{t("All keywords have a target URL.", "Semua keyword sudah punya URL target.")}</p>}
          </section>
          <section className="panel">
            <PanelHeading title={t("Unmapped articles", "Artikel belum dipetakan")} note={t(`${urlMap.unmappedArticles.length} articles have no target URL yet.`, `${urlMap.unmappedArticles.length} artikel belum punya slug/URL target.`)}/>
            {urlMap.unmappedArticles.length ? (
              <ul className="cluster-terms">
                {urlMap.unmappedArticles.slice(0, 12).map((a) => (
                  <li key={a.id}>
                    <span><strong>{a.title}</strong></span>
                    <button type="button" className="button button-secondary button-compact" onClick={() => onOpenArticle(a)}>{t("Open studio", "Buka studio")}</button>
                  </li>
                ))}
              </ul>
            ) : <p className="quiet">{t("All articles have a target URL.", "Semua artikel sudah punya URL target.")}</p>}
          </section>
        </div>
      )}
    </>}
  </>;
}
