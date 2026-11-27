"use client";

import Link from "next/link";
import { Donut } from "./charts";
import { Card, num } from "./ui";

/* The Production report's idle time. The API sends these figures only when the
 * app actually watched printers in working hours during the range. */

const KINDS = [
  { key: "waiting", label: "Waiting to be harvested", color: "var(--att)" },
  { key: "planned", label: "Idle, work planned", color: "var(--urg)" },
  { key: "nothing", label: "Idle, nothing planned", color: "var(--dim)" },
] as const;

interface PrinterIdle { label: string; waiting: number; planned: number; nothing: number; observedPct: number | null }

const hrs = (v: number) => `${v.toLocaleString("en-IN", { maximumFractionDigits: 1 })} h`;

export function IdleSection({ kpis, charts }: { kpis: Record<string, unknown>; charts: Record<string, unknown> }) {
  const byKind = Array.isArray(charts.idleByKind) ? (charts.idleByKind as { label: string; count: number }[]) : null;
  if (!byKind) {
    return (
      <div className="card px-5 py-3 text-[13px] text-mut flex items-start gap-2.5">
        <span className="pill">No idle data</span>
        <span>
          No printer was watched in working hours in this range, so there is no idle figure rather than a guess. Idle time is recorded while LayerOne is running, inside each location&rsquo;s working hours (set under <Link href="/app/settings" className="text-pri font-medium hover:underline">Settings</Link>).
        </span>
      </div>
    );
  }
  const printers = (Array.isArray(charts.idleByPrinter) ? (charts.idleByPrinter as PrinterIdle[]) : []).slice(0, 12);
  const total = num(kpis.idleHours) ?? 0;
  const watched = num(kpis.observedPct) ?? 0;
  const top = Math.max(0.1, ...printers.map((p) => p.waiting + p.planned + p.nothing));
  return (
    <>
      <div className={`card px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] ${watched < 60 ? "border-att/50" : ""}`}>
        <span className={`pill ${watched >= 90 ? "pill-ok" : watched >= 60 ? "pill-info" : "pill-att"}`}>Watched {watched}%</span>
        <span className="text-mut flex-1 min-w-[240px]">
          Idle figures cover only the {hrs(num(kpis.observedHours) ?? 0)} watched out of {hrs(num(kpis.workingHours) ?? 0)} of printer working time
          {(num(kpis.offlineHours) ?? 0) > 0 ? ` (${hrs(num(kpis.offlineHours) ?? 0)} offline, not counted as idle)` : ""}. The rest is unknown.
        </span>
        <div className="bar w-40" aria-hidden="true"><i style={{ width: `${Math.min(100, watched)}%` }} /></div>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Where idle time went" sub="Printer-hours inside working hours">
          <Donut center={hrs(total)} caption="idle" segments={byKind.map((s, i) => ({ label: s.label, value: s.count, color: KINDS[i]?.color ?? "var(--dim)" }))}
            summary={byKind.map((s) => `${s.label}: ${hrs(s.count)}`).join(", ")} empty="No idle time in the watched hours." />
        </Card>
        <Card title="Idle time by printer" sub="Most idle first">
          {total === 0 ? (
            <p className="text-center text-[13.5px] text-mut py-6">No idle time in the watched hours.</p>
          ) : (
            <>
              <ul className="flex flex-col gap-2.5">
                {printers.map((p) => {
                  const sum = p.waiting + p.planned + p.nothing;
                  const title = `${p.label}: ${KINDS.map((k) => `${k.label.toLowerCase()} ${hrs(p[k.key])}`).join(", ")} · watched ${p.observedPct ?? 0}%`;
                  return (
                    <li key={p.label} className="grid grid-cols-[minmax(0,30%)_1fr_auto] items-center gap-3 text-[13px]" title={title} aria-label={title}>
                      <span className="truncate text-mut">{p.label}</span>
                      <span className="h-2.5 rounded-[4px] bg-s2 overflow-hidden flex">
                        {KINDS.map((k) => <i key={k.key} className="block h-full" style={{ width: `${(p[k.key] / top) * 100}%`, background: k.color }} />)}
                      </span>
                      <span className="font-semibold tabular-nums">{hrs(Math.round(sum * 10) / 10)}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[12px] text-mut">
                {KINDS.map((k) => <span key={k.key} className="inline-flex items-center gap-1.5"><span className="dot" style={{ background: k.color }} />{k.label}</span>)}
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
