"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, ChevronRight, Minus, X } from "lucide-react";
import { useLocale } from "@/lib/i18n";

/** `rising` is the direction of the number, `good` whether that is welcome: a lower position is an improvement. */
export type Change = { text: string; rising: boolean; good: boolean } | undefined;
export function Kpi({ title, value, change }: { title: string; value: string; change: Change }) {
  const { t } = useLocale();
  return <div className="kpi"><dt>{title}</dt><dd><span className="kpi-value">{value}</span>
    {change && <span className={`kpi-change ${change.good ? "good" : "bad"}`}>{change.rising ? <ArrowUp size={14} aria-hidden="true"/> : <ArrowDown size={14} aria-hidden="true"/>}<span className="sr-only">{change.rising ? t("up ", "naik ") : t("down ", "turun ")}</span>{change.text}</span>}
  </dd></div>;
}
export function PageHeading({ title, subtitle, action }: { title: string; subtitle: ReactNode; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{action && <div className="heading-actions">{action}</div>}</div>;
}
export function PanelHeading({ title, note }: { title: string; note: ReactNode }) {
  return <div className="panel-heading"><div><h2>{title}</h2><p>{note}</p></div></div>;
}
export function TaskLink({ href, title, detail }: { href: string; title: string; detail: string }) {
  return <a className="task-link" href={href}><span><strong>{title}</strong><small>{detail}</small></span><ChevronRight size={16} aria-hidden="true"/></a>;
}
export function ChecklistRow({ title, detail, done }: { title: string; detail: string; done: boolean }) {
  const { t } = useLocale();
  return <div className="setting-row"><span className={`check ${done ? "done" : ""}`} aria-hidden="true">{done ? <Check size={14}/> : <Minus size={14}/>}</span><div><strong>{title}</strong><span>{detail}</span></div><span className={`tag ${done ? "tag-good" : ""}`}>{done ? t("Done", "Selesai") : t("Pending", "Belum")}</span></div>;
}
export function IntegrationRow({ name, detail, state }: { name: string; detail: string; state: string }) {
  return <div className="setting-row"><div><strong>{name}</strong><span>{detail}</span></div><span className="tag">{state}</span></div>;
}
export function EmptyState({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="empty-state"><strong>{title}</strong><span>{text}</span>{children}</div>;
}
export function Modal({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: ReactNode }) {
  const { t } = useLocale();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    if (!ref.current?.open) ref.current?.showModal();
    ref.current?.querySelector<HTMLElement>("input, select, textarea")?.focus();
    return () => opener?.focus();
  }, []);
  return <dialog ref={ref} className="modal" aria-labelledby={titleId} onClose={onClose} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="modal-card"><div className="panel-heading"><div><h2 id={titleId}>{title}</h2><p>{subtitle}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label={t("Close", "Tutup")}><X size={18}/></button></div>{children}</div></dialog>;
}
