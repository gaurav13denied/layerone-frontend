"use client";

import type { ReactNode } from "react";

/* Small SVG charts for the Reports screen, in the style of the Home dashboard:
 * theme tokens only (so light and dark both work), one y-axis, thin marks, a
 * legend whenever there are two or more series, a hover read-out on every
 * mark, and a text alternative for screen readers. Each one handles empty
 * and single-point data. */

export interface Series {
  name: string;
  values: number[];
  /** A CSS colour, always a theme token such as "var(--pri)". */
  color: string;
  /** Reference lines (a plan, a target) are dashed and never filled. */
  dashed?: boolean;
}

const nice = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString("en-IN") : (Math.round(n * 10) / 10).toLocaleString("en-IN"));

export function Legend({ items }: { items: { name: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-mut">
      {items.map((s) => (
        <li key={s.name} className="flex items-center gap-1.5">
          {s.dashed ? <i className="w-3.5 border-t-2 border-dashed" style={{ borderColor: s.color }} /> : <i className="w-3 h-[3px] rounded" style={{ background: s.color }} />}
          {s.name}
        </li>
      ))}
    </ul>
  );
}

export function ChartEmpty({ children }: { children: ReactNode }) {
  return <div className="grid place-items-center min-h-[180px] px-6 text-center text-[13px] text-mut">{children}</div>;
}

/** Smooth line through points (Catmull-Rom converted to cubic Béziers), as on Home. */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** Which x labels to print so they never collide: at most ~8, always the first and last. */
function shown(count: number, max = 8) {
  if (count <= max) return () => true;
  const step = Math.ceil((count - 1) / (max - 1));
  return (i: number) => i % step === 0 || i === count - 1;
}

/**
 * Trend over time: one or more lines on one shared axis; the first solid
 * series gets a soft area fill. Hover any column for the exact values.
 */
export function TrendChart({ labels, series, format = nice, summary, empty, id }: {
  labels: string[];
  series: Series[];
  format?: (n: number) => string;
  /** One sentence that says what the chart shows, for screen readers. */
  summary: string;
  empty: ReactNode;
  /** Unique on the page: names the gradient. */
  id: string;
}) {
  const all = series.flatMap((s) => s.values);
  if (!labels.length || !all.some((v) => v !== 0)) return <ChartEmpty>{empty}</ChartEmpty>;
  const W = 700, H = 200, top = 12, bottom = 6;
  const max = Math.max(...all, 0) * 1.12 || 1;
  const x = (i: number) => (i + 0.5) * (W / labels.length);
  const y = (v: number) => top + (1 - Math.max(0, v) / max) * (H - top - bottom);
  const ticks = [0.25, 0.5, 0.75, 1].map((t) => (max / 1.12) * t);
  const show = shown(labels.length);
  const single = labels.length === 1;
  const filled = series.find((s) => !s.dashed);
  return (
    <div className="flex flex-col gap-2">
      {series.length > 1 && <Legend items={series} />}
      <div className="relative h-[200px]" role="img" aria-label={summary}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={filled?.color ?? "var(--pri)"} stopOpacity=".2" />
              <stop offset="1" stopColor={filled?.color ?? "var(--pri)"} stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
          <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="var(--s3)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {!single && series.map((s) => {
            const line = smooth(s.values.map((v, i) => [x(i), y(v)]));
            return (
              <g key={s.name}>
                {s === filled && <path d={`${line} L${x(labels.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id}-fill)`} />}
                <path d={line} fill="none" stroke={s.color} strokeWidth={s.dashed ? 1.5 : 2} strokeDasharray={s.dashed ? "5 5" : undefined}
                  strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {ticks.map((t) => (
          <span key={t} className="absolute left-0 -translate-y-1/2 text-[10.5px] text-dim tabular-nums bg-s1 pr-1.5" style={{ top: `${(y(t) / H) * 100}%` }}>{format(t)}</span>
        ))}
        {/* one hover column per point: guide line, dots and the read-out */}
        <div className="absolute inset-0 flex">
          {labels.map((label, i) => (
            <div key={label + i} className="group relative flex-1 min-w-0">
              <div className="absolute inset-y-0 left-1/2 w-px bg-pri/25 opacity-0 group-hover:opacity-100" />
              {series.map((s) => (
                <span key={s.name} className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border-2 border-s1 ${single ? "" : "opacity-0 group-hover:opacity-100"}`}
                  style={{ top: `${(y(s.values[i] ?? 0) / H) * 100}%`, background: s.color }} />
              ))}
              <div className={`pointer-events-none absolute z-10 top-1 hidden group-hover:block rounded-lg border border-line bg-s1 shadow-[var(--shadow-lg)] px-3 py-2 text-[12px] whitespace-nowrap ${i > labels.length / 2 ? "right-1/2 mr-2" : "left-1/2 ml-2"}`}>
                <div className="font-semibold">{label}</div>
                {series.map((s) => (
                  <div key={s.name} className="flex items-center gap-1.5 text-mut tabular-nums">
                    <i className="w-2 h-2 rounded-full" style={{ background: s.color }} />{s.name} <span className="ml-auto pl-3 font-medium text-fg">{format(s.values[i] ?? 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex" aria-hidden="true">
        {labels.map((label, i) => (
          <span key={label + i} className="flex-1 min-w-0 text-center text-[11px] text-mut whitespace-nowrap overflow-visible">{show(i) ? label : ""}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * Comparison across a few groups (weeks, months): columns side by side on
 * one axis, rounded at the data end, a small gap between neighbours.
 */
export function ColumnChart({ labels, series, format = nice, summary, empty }: {
  labels: string[];
  series: Series[];
  format?: (n: number) => string;
  summary: string;
  empty: ReactNode;
}) {
  const all = series.flatMap((s) => s.values);
  if (!labels.length || !all.some((v) => v > 0)) return <ChartEmpty>{empty}</ChartEmpty>;
  const max = Math.max(...all, 0) * 1.1 || 1;
  const ticks = [0.25, 0.5, 0.75, 1].map((t) => (max / 1.1) * t);
  const show = shown(labels.length, 12);
  return (
    <div className="flex flex-col gap-2">
      {series.length > 1 && <Legend items={series} />}
      <div className="relative h-[200px]" role="img" aria-label={summary}>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="absolute left-0 -translate-y-1/2 text-[10.5px] text-dim tabular-nums bg-s1 pr-1.5">{format(t)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end border-b border-s3 pl-9">
          {labels.map((label, i) => (
            <div key={label + i} className="group relative flex-1 min-w-0 h-full flex items-end justify-center gap-[2px] px-[6%]">
              {series.map((s) => (
                <i key={s.name} className="flex-1 max-w-[28px] rounded-t-[4px] transition-[height] duration-500 group-hover:brightness-110"
                  style={{ height: `${(Math.max(0, s.values[i] ?? 0) / max) * 100}%`, minHeight: (s.values[i] ?? 0) > 0 ? 2 : 0, background: s.color }} />
              ))}
              <div className={`pointer-events-none absolute z-10 top-1 hidden group-hover:block rounded-lg border border-line bg-s1 shadow-[var(--shadow-lg)] px-3 py-2 text-[12px] whitespace-nowrap ${i > labels.length / 2 ? "right-1/2" : "left-1/2"}`}>
                <div className="font-semibold">{label}</div>
                {series.map((s) => (
                  <div key={s.name} className="flex items-center gap-1.5 text-mut tabular-nums">
                    <i className="w-2 h-2 rounded-[2px]" style={{ background: s.color }} />{s.name} <span className="ml-auto pl-3 font-medium text-fg">{format(s.values[i] ?? 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex pl-9" aria-hidden="true">
        {labels.map((label, i) => <span key={label + i} className="flex-1 min-w-0 text-center text-[11px] text-mut whitespace-nowrap">{show(i) ? label : ""}</span>)}
      </div>
    </div>
  );
}

/** Ranked comparison: one horizontal bar per item, the value written beside it. */
export function BarList({ items, format = nice, color = "var(--pri)", summary, empty, max = 8 }: {
  items: { label: string; value: number }[];
  format?: (n: number) => string;
  color?: string;
  summary: string;
  empty: ReactNode;
  max?: number;
}) {
  const list = items.filter((i) => i.value > 0).slice(0, max);
  if (!list.length) return <ChartEmpty>{empty}</ChartEmpty>;
  const top = Math.max(...list.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-2.5" aria-label={summary}>
      {list.map((i) => (
        <li key={i.label} className="grid grid-cols-[minmax(0,38%)_1fr_auto] items-center gap-3 text-[13px]" title={`${i.label}: ${format(i.value)}`}>
          <span className="truncate text-mut">{i.label}</span>
          <span className="h-2.5 rounded-[4px] bg-s2 overflow-hidden"><i className="block h-full rounded-[4px] transition-[width] duration-500" style={{ width: `${Math.max(2, (i.value / top) * 100)}%`, background: color }} /></span>
          <span className="font-semibold tabular-nums">{format(i.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Shares of a whole: a ring with the headline in the middle and a legend that carries every number. */
export function Donut({ segments, center, caption, summary, empty }: {
  segments: { label: string; value: number; color: string }[];
  center: ReactNode;
  caption: string;
  summary: string;
  empty: ReactNode;
}) {
  const total = segments.reduce((s, g) => s + g.value, 0);
  if (!total) return <ChartEmpty>{empty}</ChartEmpty>;
  const r = 52, c = 2 * Math.PI * r;
  const live = segments.filter((g) => g.value > 0);
  const starts = live.map((_, i) => live.slice(0, i).reduce((s, g) => s + g.value, 0));
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
      <div className="relative w-[148px] h-[148px] flex-none">
        <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" role="img" aria-label={summary}>
          <circle cx="64" cy="64" r={r} fill="none" stroke="var(--s2)" strokeWidth="14" />
          {live.map((g, i) => (
            <circle key={g.label} cx="64" cy="64" r={r} fill="none" stroke={g.color} strokeWidth="14"
              strokeDasharray={`${Math.max(0, (g.value / total) * c - (live.length > 1 ? 2 : 0))} ${c}`} strokeDashoffset={-((starts[i] / total) * c)}>
              <title>{`${g.label}: ${g.value}`}</title>
            </circle>
          ))}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center pointer-events-none">
          <div>
            <div className="text-[26px] font-semibold leading-none tabular-nums">{center}</div>
            <div className="text-[11.5px] text-mut mt-1">{caption}</div>
          </div>
        </div>
      </div>
      <ul className="flex flex-col gap-2 min-w-[150px]">
        {segments.map((g) => (
          <li key={g.label} className="flex items-center gap-2 text-[13px]">
            <i className="w-2.5 h-2.5 rounded-[3px] flex-none" style={{ background: g.color }} />
            <span className="text-mut flex-1">{g.label}</span>
            <span className="font-semibold tabular-nums">{g.value.toLocaleString("en-IN")}</span>
            <span className="text-dim tabular-nums w-10 text-right">{Math.round((g.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
