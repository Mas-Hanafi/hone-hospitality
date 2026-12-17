"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { useLocale } from "@/lib/i18n";
import type { DailyRow } from "@/lib/search-console";

export function shortDate(date: string, intlLocale: "en-US" | "id-ID" = "en-US") {
  return new Intl.DateTimeFormat(intlLocale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

/** Smallest 1, 2, 4, 5 × 10ⁿ that fits, so the axis ends on a round number. */
function axisMax(value: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return ([1, 2, 4, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

/** Clicks and impressions differ too much in scale to share an axis, so each gets its own plot and one crosshair. */
export function TrendCharts({ days }: { days: DailyRow[] }) {
  const { intlLocale, t } = useLocale();
  const number = new Intl.NumberFormat(intlLocale);
  const [active, setActive] = useState<number | null>(null);
  const last = days.length - 1;
  const index = active === null ? null : Math.min(active, last);
  const x = (i: number) => last ? i / last * 100 : 50;

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.max(0, Math.min(last, Math.round((e.clientX - box.left) / box.width * last))));
  }
  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((current) => Math.max(0, Math.min(last, (current ?? last) + (current === null ? 0 : step))));
  }

  return <div className="trend" onKeyDown={onKeyDown}>
    {([["clicks", t("Daily clicks", "Klik per hari")], ["impressions", t("Daily impressions", "Tayangan per hari")]] as const).map(([metric, title]) => {
      const max = axisMax(Math.max(...days.map((d) => d[metric])));
      const y = (value: number) => 100 - value / max * 100;
      const line = days.map((d, i) => `${i ? "L" : "M"}${x(i)} ${y(d[metric])}`).join(" ");
      const marker = index ?? last;
      return <div className="trend-plot" key={metric}>
        <h3>{title}</h3>
        <div className="trend-body">
          <div className="trend-y" aria-hidden="true">{[max, ...(max % 2 ? [] : [max / 2]), 0].map((tick) => <span key={tick} style={{ top: `${y(tick)}%` }}>{number.format(tick)}</span>)}</div>
          <div className="trend-area" tabIndex={0} role="img" aria-label={t(`${title}, ${shortDate(days[0].date, intlLocale)} to ${shortDate(days[last].date, intlLocale)}. Use left and right arrows to inspect days; full numbers are in the table below.`, `${title}, ${shortDate(days[0].date, intlLocale)} sampai ${shortDate(days[last].date, intlLocale)}. Panah kiri dan kanan memilih hari; semua angka ada di tabel di bawah grafik.`)} onPointerMove={onPointerMove} onPointerDown={onPointerMove} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {[0, 50, 100].map((line) => <line key={line} className="trend-grid" x1="0" x2="100" y1={line} y2={line}/>)}
              {last > 0 && <><path className="trend-fill" d={`${line} L100 100 L0 100Z`}/><path className="trend-line" d={line}/></>}
            </svg>
            {index !== null && <i className="trend-cross" style={{ left: `${x(index)}%` }}/>}
            <i className="trend-dot" style={{ left: `${x(marker)}%`, top: `${y(days[marker][metric])}%` }}/>
            {index !== null && <div className={`trend-tip ${x(index) > 50 ? "left" : ""}`} style={{ left: `${x(index)}%` }}><strong>{number.format(days[index][metric])}</strong><span>{shortDate(days[index].date, intlLocale)}</span></div>}
          </div>
        </div>
      </div>;
    })}
    <div className="trend-x" aria-hidden="true">{[...new Set([0, Math.round(last / 2), last])].map((i) => <span key={i}>{shortDate(days[i].date, intlLocale)}</span>)}</div>
    <p className="sr-only" aria-live="polite">{index !== null && `${shortDate(days[index].date, intlLocale)}: ${days[index].clicks} ${t("clicks", "klik")}, ${days[index].impressions} ${t("impressions", "tayangan")}`}</p>
  </div>;
}
