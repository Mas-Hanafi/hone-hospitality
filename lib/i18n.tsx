"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { AuditSeverity } from "@/lib/audit";
import type { DataClass } from "@/lib/integrations";
import type { SeoTaskSource } from "@/lib/visibility";
import type { Article, ContentOrigin, Keyword } from "@/lib/workspace";

export type Locale = "en" | "id";
const LOCALE_KEY = "hone-seo-locale";

type LocaleContextValue = {
  locale: Locale;
  intlLocale: "en-US" | "id-ID";
  setLocale: (next: Locale) => void;
  /** Returns English (US) by default, or Indonesian when `id` is selected. */
  t: (en: string, id: string) => string;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  intlLocale: "en-US",
  setLocale: () => undefined,
  t: (en) => en,
});

function readInitialLocale(): Locale {
  if (typeof window === "undefined") return "en";
  try {
    return window.localStorage.getItem(LOCALE_KEY) === "id" ? "id" : "en";
  } catch {
    return "en";
  }
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale === "id" ? "id" : "en";
  }, [locale]);

  function setLocale(next: Locale) {
    setLocaleState(next);
    try { window.localStorage.setItem(LOCALE_KEY, next); } catch { /* ignore storage errors */ }
  }

  const value: LocaleContextValue = {
    locale,
    intlLocale: locale === "id" ? "id-ID" : "en-US",
    setLocale,
    t: (en, id) => (locale === "id" ? id : en),
  };

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

export const STATUS_LABELS: Record<Locale, Record<Article["status"], string>> = {
  en: { Idea: "Idea", Research: "Research", Draft: "Draft", Review: "Review", Ready: "Ready", Published: "Published" },
  id: { Idea: "Ide", Research: "Riset", Draft: "Draf", Review: "Review", Ready: "Siap terbit", Published: "Terbit" },
};

export const INTENT_LABELS: Record<Locale, Record<Keyword["intent"], string>> = {
  en: { Informational: "Informational", Commercial: "Commercial", Transactional: "Transactional", Navigational: "Navigational" },
  id: { Informational: "Informasional", Commercial: "Komersial", Transactional: "Transaksional", Navigational: "Navigasional" },
};

export const PRIORITY_LABELS: Record<Locale, Record<Keyword["priority"], string>> = {
  en: { High: "High", Medium: "Medium", Low: "Low" },
  id: { High: "Tinggi", Medium: "Sedang", Low: "Rendah" },
};

export const ORIGIN_LABELS: Record<Locale, Record<ContentOrigin, string>> = {
  en: { manual: "Manual", template: "Local template", ai_suggestion: "AI suggestion" },
  id: { manual: "Manual", template: "Template lokal", ai_suggestion: "Saran AI" },
};

export const SEVERITY_LABELS: Record<Locale, Record<AuditSeverity, string>> = {
  en: { high: "High", medium: "Medium", low: "Low" },
  id: { high: "Tinggi", medium: "Sedang", low: "Rendah" },
};

export const DATA_CLASS_LABELS: Record<Locale, Record<DataClass, string>> = {
  en: {
    observed: "Observed · First-party data",
    estimated: "Estimated · Third-party estimate",
    manual: "Manual · Owner entry",
  },
  id: {
    observed: "Observed · Data asli",
    estimated: "Estimated · Estimasi pihak ketiga",
    manual: "Manual · Catatan pemilik",
  },
};

export const SOURCE_LABELS: Record<Locale, Record<SeoTaskSource, string>> = {
  en: {
    gsc: "Search Console",
    audit: "Technical Audit",
    content: "Editorial",
    backlinks: "Backlinks",
    ai_visibility: "AI Visibility",
    manual: "Manual",
  },
  id: {
    gsc: "Search Console",
    audit: "Audit Teknis",
    content: "Editorial",
    backlinks: "Backlink",
    ai_visibility: "AI Visibility",
    manual: "Manual",
  },
};
