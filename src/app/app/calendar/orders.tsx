"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

/* Orders received, month by month. Shown only when the farm switched it on in Settings. */

type Source = "whatsapp" | "manual" | "online";
interface Entry { key: string; kind: "order" | "shop"; day: string; source: Source; sourceLabel: string; who: string; ref: string; pieces: number; cancelled: boolean; title: string; details: string[] }
interface Month { enabled: boolean; month: string; today: string; kinds: string[]; entries: Entry[] }

const SOURCE: Record<Source, { label: string; pill: string; dot: string }> = {
  whatsapp: { label: "WhatsApp", pill: "pill-ok", dot: "var(--ok)" },
  manual: { label: "Added here", pill: "pill-pri", dot: "var(--pri)" },
  online: { label: "Online", pill: "pill-info", dot: "var(--info)" },
};
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const monthLabel = (month: string) => utc(`${month}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = (day: string) => utc(day).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
function shiftMonth(month: string, by: number) {
  const d = utc(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}
/** The month as cells, Monday first; null before the 1st. */
function cells(month: string): (string | null)[] {
  const first = utc(`${month}-01`);
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const blank = (first.getUTCDay() + 6) % 7;
  return [...Array<null>(blank).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}

export function OrdersCalendar({ canEdit }: { canEdit: boolean }) {
  /** "" means the farm's current month, which the server decides. */
  const [month, setMonth] = useState("");
  const [data, setData] = useState<Month | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<Month>(`/calendar/orders${month ? `?month=${month}` : ""}`).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, [month]);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  if (error) return <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>;
  if (!data) return <div className="h-64 rounded-[10px] bg-s1 animate-pulse" />;
  if (!data.enabled) {
    return canEdit ? (
      <section className="card p-5 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px]">
          <h2 className="text-[14px] font-semibold tracking-tight">Orders on the calendar</h2>
          <p className="text-[12.5px] text-mut mt-0.5">See which orders arrived on which day. It is switched off for this farm.</p>
        </div>
        <Link href="/app/settings?tab=calendar" className="btn btn-ghost btn-sm">Switch on in Settings</Link>
      </section>
    ) : null;
  }

  const byDay = new Map<string, Entry[]>();
  for (const e of data.entries) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  const picked = day && day.startsWith(data.month) ? day : null;
  const list = picked ? (byDay.get(picked) ?? []) : data.entries;
  const counted = data.entries.filter((e) => !e.cancelled);
  const move = (by: number) => { setDay(null); setMonth(shiftMonth(data.month, by)); };

  return (
    <section className="card min-w-0">
      <div className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3">
        <div className="flex-1 min-w-[200px]">
          <h2 className="text-[14px] font-semibold tracking-tight">Orders received</h2>
          <p className="text-[12.5px] text-mut mt-0.5 tabular-nums">{counted.length} order{counted.length === 1 ? "" : "s"} · {counted.reduce((n, e) => n + e.pieces, 0)} pieces in {monthLabel(data.month)}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button className="btn btn-ghost btn-sm" onClick={() => move(-1)} aria-label="Previous month">‹</button>
          <span className="text-[13px] font-semibold w-[130px] text-center">{monthLabel(data.month)}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => move(1)} aria-label="Next month">›</button>
        </div>
      </div>

      <div className="px-3 sm:px-5 pb-3">
        <div className="grid grid-cols-7 gap-1 text-[11px] font-semibold text-mut">{WEEK.map((w) => <div key={w} className="px-1">{w}</div>)}</div>
        <div className="grid grid-cols-7 gap-1 mt-1">
          {cells(data.month).map((d, i) => {
            if (!d) return <div key={`blank-${i}`} />;
            const mine = byDay.get(d) ?? [];
            return (
              <button key={d} onClick={() => setDay(picked === d ? null : d)} aria-pressed={picked === d}
                aria-label={`${dayLabel(d)}, ${mine.length} orders`}
                className={`min-w-0 min-h-[52px] sm:min-h-[76px] rounded-lg border p-1 text-left flex flex-col gap-1 ${picked === d ? "border-pri bg-pri/10" : "border-line hover:bg-s2"}`}>
                <span className={`text-[11.5px] tabular-nums ${d === data.today ? "font-bold text-pri" : "text-mut"}`}>{Number(d.slice(8))}</span>
                {mine.slice(0, 2).map((e) => (
                  <span key={e.key} className="hidden sm:flex items-center gap-1 min-w-0 text-[11px]">
                    <span className="w-1.5 h-1.5 rounded-full flex-none" style={{ background: SOURCE[e.source].dot }} />
                    <span className={`truncate ${e.cancelled ? "line-through text-dim" : ""}`}>{e.who}</span>
                  </span>
                ))}
                {mine.length > 0 && <span className={`text-[11px] font-semibold tabular-nums ${mine.length > 2 ? "" : "sm:hidden"}`}>{mine.length > 2 ? `+${mine.length - 2}` : mine.length}<span className="hidden sm:inline">{mine.length > 2 ? " more" : ""}</span></span>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[12px] text-mut">
          {(Object.keys(SOURCE) as Source[]).map((s) => <span key={s} className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: SOURCE[s].dot }} />{SOURCE[s].label}</span>)}
        </div>
      </div>

      <div className="border-t border-line">
        <div className="flex items-center gap-2 px-5 py-2 bg-s2">
          <span className="text-[12.5px] font-semibold">{picked ? dayLabel(picked) : "All of this month"}</span>
          {picked && <button className="ml-auto text-[12px] font-semibold text-pri hover:underline" onClick={() => setDay(null)}>Show the month</button>}
        </div>
        {list.length === 0 ? (
          <p className="px-5 py-4 text-[13px] text-mut">{picked ? "No order arrived on this day." : "No orders arrived in this month."}</p>
        ) : (
          <ul className="max-h-[360px] overflow-y-auto">
            {[...list].reverse().map((e) => (
              <li key={e.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 border-b border-line last:border-b-0">
                <span className="w-[88px] flex-none text-[12.5px] text-mut tabular-nums">{dayLabel(e.day)}</span>
                <div className="flex-1 min-w-[180px]">
                  <div className={`text-[13.5px] font-medium ${e.cancelled ? "line-through text-mut" : ""}`}>{e.who} · {e.ref}</div>
                  <div className="text-[12.5px] text-mut truncate">{e.details.slice(1, -1).join(", ")}</div>
                </div>
                <span className="text-[13px] tabular-nums">{e.pieces} pcs</span>
                <span className={`pill ${SOURCE[e.source].pill}`}>{e.source === "online" ? e.sourceLabel : SOURCE[e.source].label}</span>
                {e.cancelled && <span className="pill pill-urg">Cancelled</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
