"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Check, CheckCircle2, ClipboardCheck, ExternalLink, Info, Plus, Sparkles, Trash2 } from "lucide-react";
import { EmptyState, PanelHeading } from "@/components/ui";
import { fetchVisibility, fetchWeeklyCenter, messageOf, postVisibility, postWeeklyTask } from "@/lib/api";
import { computeVisibilitySummary, type AiPrompt, type AiVisibilitySnapshot, type SeoTask, type SeoTaskSource, type WeeklyReview } from "@/lib/visibility";
import { DEMO_DOMAIN, INTENTS, PRIORITIES, localDate, type Keyword, type Site } from "@/lib/workspace";

const INTENT_LABELS: Record<Keyword["intent"], string> = { Informational: "Informasional", Commercial: "Komersial", Transactional: "Transaksional", Navigational: "Navigasional" };
const PRIORITY_LABELS: Record<Keyword["priority"], string> = { High: "Tinggi", Medium: "Sedang", Low: "Rendah" };
const SOURCE_LABELS: Record<SeoTaskSource, string> = {
  gsc: "Search Console",
  audit: "Audit Teknis",
  content: "Editorial",
  backlinks: "Backlink",
  ai_visibility: "AI Visibility",
  manual: "Manual",
};

type SubTab = "weekly" | "visibility";

const fmtDate = (iso: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(iso));

export function VisibilityWeeklyCenter({ site, demo, notify }: { site: Site; demo: boolean; notify: (message: string) => void }) {
  const isDemoSite = demo || site.domain === DEMO_DOMAIN;
  const [tab, setTab] = useState<SubTab>("weekly");

  // Weekly Center state
  const [review, setReview] = useState<WeeklyReview | null>(null);
  const [tasks, setTasks] = useState<SeoTask[]>([]);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);
  const [manualTitle, setManualTitle] = useState("");
  const [manualDetail, setManualDetail] = useState("");
  const [manualPriority, setManualPriority] = useState<Keyword["priority"]>("Medium");

  // AI Visibility state
  const [prompts, setPrompts] = useState<AiPrompt[]>([]);
  const [snapshots, setSnapshots] = useState<AiVisibilitySnapshot[]>([]);
  const [newPrompt, setNewPrompt] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [newIntent, setNewIntent] = useState<Keyword["intent"]>("Informational");

  // Snapshot capture form
  const [snapPromptId, setSnapPromptId] = useState("");
  const [snapPromptText, setSnapPromptText] = useState("");
  const [snapProvider, setSnapProvider] = useState("ChatGPT");
  const [snapModel, setSnapModel] = useState("GPT-4o / Web");
  const [snapDate, setSnapDate] = useState(() => localDate(new Date()));
  const [snapLocation, setSnapLocation] = useState("Indonesia (ID)");
  const [snapMentioned, setSnapMentioned] = useState(false);
  const [snapCitedUrls, setSnapCitedUrls] = useState("");
  const [snapExcerpt, setSnapExcerpt] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isDemoSite) return;
    let cancelled = false;
    fetchWeeklyCenter(site.id).then((res) => {
      if (!cancelled) { setReview(res.review); setTasks(res.tasks); }
    }, () => undefined);
    fetchVisibility(site.id).then((res) => {
      if (!cancelled) { setPrompts(res.prompts); setSnapshots(res.snapshots); }
    }, () => undefined);
    return () => { cancelled = true; };
  }, [site.id, isDemoSite]);

  async function refreshWeekly() {
    if (isDemoSite) return;
    try {
      const res = await fetchWeeklyCenter(site.id);
      setReview(res.review);
      setTasks(res.tasks);
    } catch (e) { notify(messageOf(e)); }
  }

  async function addPromptSubmit(e: FormEvent) {
    e.preventDefault();
    if (!newPrompt.trim()) return;
    setBusy(true);
    try {
      const res = await postVisibility({ siteId: site.id, action: "add_prompt", prompt: newPrompt, topic: newTopic, intent: newIntent });
      setPrompts(res.prompts);
      setSnapshots(res.snapshots);
      setNewPrompt(""); setNewTopic("");
      notify("Prompt ditambahkan ke pustaka uji sampel.");
      refreshWeekly();
    } catch (e) { notify(messageOf(e)); }
    finally { setBusy(false); }
  }

  async function removePrompt(id: string) {
    try {
      const res = await postVisibility({ siteId: site.id, action: "delete_prompt", id });
      setPrompts(res.prompts);
      notify("Prompt dihapus.");
    } catch (e) { notify(messageOf(e)); }
  }

  async function recordSnapshotSubmit(e: FormEvent) {
    e.preventDefault();
    if (!snapPromptText.trim()) return notify("Pilih atau tulis prompt yang diuji.");
    setBusy(true);
    try {
      const res = await postVisibility({
        siteId: site.id,
        action: "record_snapshot",
        promptId: snapPromptId,
        promptText: snapPromptText,
        provider: snapProvider,
        model: snapModel,
        testedAt: `${snapDate}T12:00:00`,
        location: snapLocation,
        mentionedBrand: snapMentioned,
        citedUrlsText: snapCitedUrls,
        answerExcerpt: snapExcerpt,
      });
      setPrompts(res.prompts);
      setSnapshots(res.snapshots);
      setSnapExcerpt(""); setSnapCitedUrls(""); setSnapMentioned(false);
      notify("Hasil uji sampel AI berhasil dicatat.");
      refreshWeekly();
    } catch (e) { notify(messageOf(e)); }
    finally { setBusy(false); }
  }

  async function removeSnapshot(id: string) {
    try {
      const res = await postVisibility({ siteId: site.id, action: "delete_snapshot", id });
      setSnapshots(res.snapshots);
      notify("Snapshot uji dihapus.");
      refreshWeekly();
    } catch (e) { notify(messageOf(e)); }
  }

  async function approveProposal(p: WeeklyReview["proposals"][number]) {
    try {
      const res = await postWeeklyTask({ ...p, siteId: site.id, action: "approve_proposal" });
      setTasks(res.tasks);
      setDismissedKeys((prev) => [...prev, p.title]);
      notify("Usulan disetujui dan masuk ke daftar Tugas Aktif.");
    } catch (e) { notify(messageOf(e)); }
  }

  async function addManualTask(e: FormEvent) {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    try {
      const res = await postWeeklyTask({
        siteId: site.id,
        action: "add_manual_task",
        title: manualTitle,
        detail: manualDetail,
        priority: manualPriority,
        source: "manual",
        evidence: "Ditambahkan manual oleh pemilik.",
      });
      setTasks(res.tasks);
      setManualTitle(""); setManualDetail("");
      notify("Tugas aktif ditambahkan.");
    } catch (e) { notify(messageOf(e)); }
  }

  async function toggleTaskDone(task: SeoTask) {
    const nextStatus = task.status === "done" ? "active" : "done";
    try {
      const res = await postWeeklyTask({ siteId: site.id, action: "update_status", id: task.id, status: nextStatus });
      setTasks(res.tasks);
      notify(nextStatus === "done" ? "Tugas ditandai selesai." : "Tugas dibuka kembali.");
    } catch (e) { notify(messageOf(e)); }
  }

  async function removeTask(id: string) {
    try {
      const res = await postWeeklyTask({ siteId: site.id, action: "delete_task", id });
      setTasks(res.tasks);
      notify("Tugas dihapus.");
    } catch (e) { notify(messageOf(e)); }
  }

  const visSummary = computeVisibilitySummary(prompts, snapshots);
  const existingTaskTitles = new Set(tasks.map((t) => t.title.toLowerCase()));
  const openProposals = (review?.proposals ?? []).filter(
    (p) => !dismissedKeys.includes(p.title) && !existingTaskTitles.has(p.title.toLowerCase()),
  );
  const activeTasks = tasks.filter((t) => t.status === "active");
  const doneTasks = tasks.filter((t) => t.status === "done");

  return <>
    {isDemoSite && (
      <div className="notice">
        <AlertTriangle size={18} aria-hidden="true"/>
        <div>
          <strong>AI Visibility & Weekly Center aktif untuk website milik Anda</strong>
          <span>Tambahkan website Anda di halaman Website untuk mencatat uji sampel AI dan menjalankan review mingguan berbasis bukti.</span>
        </div>
        {!demo && <a className="button button-secondary" href="#sites">Tambah website</a>}
      </div>
    )}

    <div className="subtab-bar">
      <div className="segmented" role="tablist" aria-label="AI Visibility dan Weekly Center">
        <button type="button" role="tab" aria-selected={tab === "weekly"} onClick={() => setTab("weekly")}>
          <ClipboardCheck size={14} aria-hidden="true"/> Weekly Action Center ({activeTasks.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === "visibility"} onClick={() => setTab("visibility")}>
          <Sparkles size={14} aria-hidden="true"/> AI Visibility — Uji Sampel ({snapshots.length})
        </button>
      </div>
    </div>

    {tab === "weekly" && <>
      <section className="panel">
        <PanelHeading
          title="Ringkasan Mingguan Berbasis Bukti"
          note={review ? `Disusun dari sumber data aktual ${review.siteDomain} per ${fmtDate(review.generatedAt)}. Tidak ada angka yang dikarang.` : "Memuat ringkasan dari semua sumber data…"}
        />
        {review && (
          <div className="cluster-grid" style={{ marginTop: 14 }}>
            {review.sources.map((src) => (
              <div className="panel" key={src.source} style={{ padding: 14 }}>
                <div className="issue-head" style={{ marginBottom: 4 }}>
                  <span className={`tag ${src.available ? "tag-good" : ""}`}>{src.label}</span>
                  <span className="muted-text" style={{ marginLeft: "auto", fontSize: 13 }}>{src.period}</span>
                </div>
                <strong style={{ display: "block", fontSize: 16 }}>{src.headline}</strong>
                <p className="muted-text" style={{ fontSize: 13, marginTop: 4 }}>{src.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <PanelHeading
          title="Usulan Tugas (Perlu Review Manusia)"
          note="Setiap rekomendasi menautkan bukti sumber. Usulan tidak pernah langsung menjadi tugas aktif sebelum Anda menyetujuinya."
        />
        {openProposals.length ? (
          <div style={{ marginTop: 10 }}>
            {openProposals.map((p, idx) => (
              <div className="issue-row" key={`${p.title}-${idx}`}>
                <div className="issue-head">
                  <span className={`tag severity-${p.priority === "High" ? "high" : p.priority === "Medium" ? "medium" : "low"}`}>{PRIORITY_LABELS[p.priority]}</span>
                  <span className="tag">{SOURCE_LABELS[p.source]}</span>
                  <strong>{p.title}</strong>
                </div>
                <p className="issue-rec">{p.detail}</p>
                <p className="issue-evidence"><strong>Bukti:</strong> {p.evidence}</p>
                <div className="heading-actions" style={{ marginTop: 10 }}>
                  <button type="button" className="button button-primary button-compact" onClick={() => approveProposal(p)} disabled={isDemoSite}>
                    <Check size={14} aria-hidden="true"/> Setujui jadi tugas aktif
                  </button>
                  <button type="button" className="button button-secondary button-compact" onClick={() => setDismissedKeys((prev) => [...prev, p.title])}>Abaikan</button>
                  {p.evidenceRef && <a className="button button-secondary button-compact" href={p.evidenceRef}>Lihat sumber</a>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Tidak ada usulan baru" text="Semua rekomendasi berbasis bukti saat ini sudah direview atau belum ada anomali baru."/>
        )}
      </section>

      <div className="two-columns" style={{ marginTop: 16 }}>
        <section className="panel">
          <PanelHeading title={`Tugas Aktif (${activeTasks.length}) & Selesai (${doneTasks.length})`} note="Kelola daftar pekerjaan SEO yang sudah Anda setujui."/>
          {tasks.length ? (
            <ul className="fact-list">
              {tasks.map((task) => (
                <li className="fact-item" key={task.id}>
                  <label className="fact-check-label">
                    <input type="checkbox" checked={task.status === "done"} onChange={() => toggleTaskDone(task)}/>
                    <div>
                      <strong className={task.status === "done" ? "fact-done" : undefined}>{task.title}</strong>
                      <span className="muted-text">{SOURCE_LABELS[task.source]} · {PRIORITY_LABELS[task.priority]} · {task.evidence}</span>
                    </div>
                  </label>
                  <button type="button" className="icon-button row-delete" onClick={() => removeTask(task.id)} aria-label={`Hapus tugas ${task.title}`}><Trash2 size={16}/></button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Belum ada tugas aktif" text="Setujui usulan di atas atau tambahkan tugas manual di samping."/>
          )}
        </section>

        <section className="panel">
          <PanelHeading title="Tambah Tugas Manual" note="Catat aksi SEO lain yang ingin dikerjakan minggu ini."/>
          <form className="modal-form" onSubmit={addManualTask}>
            <label className="field">
              <span>Judul tugas</span>
              <input value={manualTitle} onChange={(e) => setManualTitle(e.target.value)} placeholder="mis. Perbarui internal link di halaman panduan utama" required disabled={isDemoSite}/>
            </label>
            <label className="field">
              <span>Catatan / bukti (opsional)</span>
              <input value={manualDetail} onChange={(e) => setManualDetail(e.target.value)} placeholder="Alasan atau halaman target" disabled={isDemoSite}/>
            </label>
            <label className="field">
              <span>Prioritas</span>
              <select value={manualPriority} onChange={(e) => setManualPriority(e.target.value as Keyword["priority"])} disabled={isDemoSite}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
              </select>
            </label>
            <div className="modal-actions">
              <button type="submit" className="button button-primary" disabled={isDemoSite}><Plus size={15} aria-hidden="true"/> Tambah tugas</button>
            </div>
          </form>
        </section>
      </div>
    </>}

    {tab === "visibility" && <>
      <div className="notice">
        <Info size={18} aria-hidden="true"/>
        <div>
          <strong>Ini adalah uji sampel terbatas — bukan share of voice universal</strong>
          <span>Jawaban AI berubah menurut waktu, lokasi, riwayat percakapan, dan versi model. Gunakan pustaka prompt tetap untuk memantau tren sampel secara konsisten.</span>
        </div>
      </div>

      <dl className="panel kpi-strip">
        <div className="kpi"><dt>Total Uji Sampel (n)</dt><dd><span className="kpi-value">{visSummary.sampleSize}</span></dd></div>
        <div className="kpi"><dt>Prompt di Pustaka</dt><dd><span className="kpi-value">{visSummary.promptCount}</span></dd></div>
        <div className="kpi"><dt>Penyebutan Merek (Sampel)</dt><dd><span className="kpi-value">{visSummary.mentionRate !== null ? `${Math.round(visSummary.mentionRate * 100)}%` : "–"}</span><span className="muted-text">({visSummary.mentionCount}/{visSummary.sampleSize})</span></dd></div>
        <div className="kpi"><dt>Sitasi Domain (Sampel)</dt><dd><span className="kpi-value good">{visSummary.citationRate !== null ? `${Math.round(visSummary.citationRate * 100)}%` : "–"}</span><span className="muted-text">({visSummary.citationCount}/{visSummary.sampleSize})</span></dd></div>
      </dl>

      <div className="two-columns">
        <section className="panel">
          <PanelHeading title="Pustaka Prompt Tetap" note="Kelompokkan prompt uji menurut topik dan maksud pencarian."/>
          <form className="modal-form" onSubmit={addPromptSubmit}>
            <label className="field">
              <span>Prompt uji</span>
              <input value={newPrompt} onChange={(e) => setNewPrompt(e.target.value)} placeholder="mis. Rekomendasi pantai keluarga terbaik di Gunungkidul" required disabled={isDemoSite || busy}/>
            </label>
            <div className="two-columns">
              <label className="field">
                <span>Topik</span>
                <input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="mis. Wisata pantai" disabled={isDemoSite || busy}/>
              </label>
              <label className="field">
                <span>Maksud pencarian</span>
                <select value={newIntent} onChange={(e) => setNewIntent(e.target.value as Keyword["intent"])} disabled={isDemoSite || busy}>
                  {INTENTS.map((i) => <option key={i} value={i}>{INTENT_LABELS[i]}</option>)}
                </select>
              </label>
            </div>
            <div className="modal-actions">
              <button type="submit" className="button button-primary" disabled={isDemoSite || busy}><Plus size={15} aria-hidden="true"/> Simpan prompt</button>
            </div>
          </form>

          {prompts.length > 0 && (
            <ul className="cluster-terms" style={{ marginTop: 16 }}>
              {prompts.map((p) => (
                <li key={p.id}>
                  <div>
                    <strong>{p.prompt}</strong>
                    <small className="muted-text" style={{ display: "block" }}>{p.topic} · {INTENT_LABELS[p.intent]}</small>
                  </div>
                  <div className="row-actions" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="button button-secondary button-compact"
                      onClick={() => { setSnapPromptId(p.id); setSnapPromptText(p.prompt); }}
                    >
                      Uji
                    </button>
                    <button type="button" className="icon-button row-delete" onClick={() => removePrompt(p.id)} aria-label={`Hapus prompt ${p.prompt}`}><Trash2 size={16}/></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <PanelHeading title="Catat Hasil Uji Sampel (Manual)" note={`Domain ${site.domain} otomatis dicek pada daftar URL yang disitasi.`}/>
          <form className="modal-form" onSubmit={recordSnapshotSubmit}>
            <label className="field">
              <span>Prompt yang diuji</span>
              <input value={snapPromptText} onChange={(e) => setSnapPromptText(e.target.value)} placeholder="Pilih tombol 'Uji' di kiri atau ketik langsung" required disabled={isDemoSite || busy}/>
            </label>
            <div className="two-columns">
              <label className="field">
                <span>Penyedia AI</span>
                <input value={snapProvider} onChange={(e) => setSnapProvider(e.target.value)} placeholder="ChatGPT / Gemini / Perplexity" required disabled={isDemoSite || busy}/>
              </label>
              <label className="field">
                <span>Model</span>
                <input value={snapModel} onChange={(e) => setSnapModel(e.target.value)} placeholder="mis. GPT-4o, Gemini 2.5" disabled={isDemoSite || busy}/>
              </label>
            </div>
            <div className="two-columns">
              <label className="field">
                <span>Tanggal uji</span>
                <input type="date" value={snapDate} onChange={(e) => setSnapDate(e.target.value)} max="9999-12-31" required disabled={isDemoSite || busy}/>
              </label>
              <label className="field">
                <span>Lokasi / bahasa</span>
                <input value={snapLocation} onChange={(e) => setSnapLocation(e.target.value)} placeholder="Indonesia (ID)" disabled={isDemoSite || busy}/>
              </label>
            </div>
            <label className="fact-check-label">
              <input type="checkbox" checked={snapMentioned} onChange={(e) => setSnapMentioned(e.target.checked)} disabled={isDemoSite || busy}/>
              <span><strong>Merek / nama website disebut dalam jawaban AI</strong></span>
            </label>
            <label className="field">
              <span>URL yang disitasi (1 URL per baris, opsional)</span>
              <textarea rows={3} value={snapCitedUrls} onChange={(e) => setSnapCitedUrls(e.target.value)} placeholder={`https://${site.domain}/artikel-terkait\nhttps://sumber-lain.com/halaman`} disabled={isDemoSite || busy}/>
            </label>
            <label className="field">
              <span>Kutipan ringkas jawaban AI</span>
              <textarea rows={3} value={snapExcerpt} onChange={(e) => setSnapExcerpt(e.target.value)} placeholder="Tempel cuplikan jawaban relevan sebagai bukti sampel..." disabled={isDemoSite || busy}/>
            </label>
            <div className="modal-actions">
              <button type="submit" className="button button-primary" disabled={isDemoSite || busy}><CheckCircle2 size={15} aria-hidden="true"/> Simpan hasil uji</button>
            </div>
          </form>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <PanelHeading title="Riwayat Snapshot Uji Sampel" note="Setiap baris menyimpan konteks penyedia, model, tanggal, lokasi, kutipan jawaban, dan URL sitasi."/>
        {snapshots.length ? (
          <div style={{ marginTop: 10 }}>
            {snapshots.map((s) => (
              <div className="issue-row" key={s.id}>
                <div className="issue-head">
                  <span className="tag">{s.provider} · {s.model}</span>
                  <span className={`tag ${s.mentionedBrand ? "tag-good" : ""}`}>{s.mentionedBrand ? "Merek disebut" : "Tidak disebut"}</span>
                  <span className={`tag ${s.citedOwnedDomain ? "tag-good" : ""}`}>{s.citedOwnedDomain ? "Domain disitasi" : "Belum disitasi"}</span>
                  <span className="muted-text" style={{ marginLeft: "auto", fontSize: 13 }}>{fmtDate(s.testedAt)} · {s.location}</span>
                  <button type="button" className="icon-button row-delete" onClick={() => removeSnapshot(s.id)} aria-label="Hapus snapshot uji"><Trash2 size={15}/></button>
                </div>
                <strong style={{ display: "block", marginBottom: 4 }}>{s.promptText}</strong>
                {s.answerExcerpt && <p className="issue-evidence">&ldquo;{s.answerExcerpt}&rdquo;</p>}
                {s.citedUrls.length > 0 && (
                  <div className="chip-list" style={{ marginTop: 6 }}>
                    {s.citedUrls.map((u) => (
                      <a key={u} href={u} target="_blank" rel="noreferrer" className="url-chip" style={{ textDecoration: "none" }}>
                        {u.slice(0, 50)} <ExternalLink size={12} aria-hidden="true"/>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Belum ada snapshot uji sampel" text="Tambahkan prompt di pustaka lalu catat hasil uji manual pertama Anda."/>
        )}
      </section>
    </>}
  </>;
}
