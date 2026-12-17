"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ApiError, fetchWorkspace, messageOf, storeWorkspace, type SavedWorkspace } from "@/lib/api";
import { LocaleProvider } from "@/lib/i18n";
import { createSeed, DEMO_DOMAIN, parseWorkspace, STORE_KEY } from "@/lib/workspace";

const loading = () => <div className="loading-screen">Loading dashboard…</div>;
// The workspace reads the address bar and the clock of this browser, so it is not rendered on the server.
const Workspace = dynamic(() => import("@/components/workspace"), { ssr: false, loading });

/** Up to v0.3 everything was kept in the browser. That data moves to the database once; the browser copy stays as it was. */
async function load(): Promise<SavedWorkspace> {
  const saved = await fetchWorkspace();
  if (saved) return saved;
  const old = parseWorkspace(localStorage.getItem(STORE_KEY) ?? "");
  if (!old || old.sites.every((s) => s.domain === DEMO_DOMAIN)) return { data: createSeed(), version: 0 };
  try { return { data: old, version: (await storeWorkspace(old, 0)).version }; }
  catch (error) {
    const winner = error instanceof ApiError && error.code === "conflict" ? await fetchWorkspace() : null;
    if (winner) return winner; // Another tab was first.
    throw error;
  }
}

export default function Dashboard({ canSignOut, demo = false }: { canSignOut: boolean; demo?: boolean }) {
  const [initial, setInitial] = useState<SavedWorkspace | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (demo ? Promise.resolve({ data: createSeed(), version: 0 }) : load()).then((found) => { if (!cancelled) setInitial(found); }, (e) => { if (!cancelled) setError(messageOf(e)); });
    return () => { cancelled = true; };
  }, [attempt, demo]);

  if (initial) return <LocaleProvider><Workspace initial={initial} canSignOut={canSignOut} demo={demo}/></LocaleProvider>;
  if (!error) return loading();
  return <div className="loading-screen"><div className="empty-state" role="alert"><strong>Failed to load data</strong><span>{error}</span><button className="button button-primary" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Try again</button></div></div>;
}
