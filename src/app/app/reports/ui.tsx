"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";

/* ---------- what the API sends ---------- */

export type ColumnType = "text" | "number" | "money" | "pct" | "date" | "days" | "kg" | "hours";
export type Cell = string | number | null;
export interface Column { key: string; label: string; type: ColumnType }
export interface Table { columns: Column[]; rows: Record<string, Cell>[] }

export interface ReportData {
  report: string;
  name: string;
  available: boolean;
  /** Set when the report's module is switched off for the farm. */
  module?: string;
  reason?: string;
  range?: { from: string; to: string };
  kpis?: Record<string, unknown>;
  charts?: Record<string, unknown>;
  table?: Table;
  notes?: string[];
}
export interface ReportIndex {
  today: string;
  canExport: boolean;
  canShare: boolean;
  reports: { key: string; name: string; available: boolean; module: string | null }[];
}

/* ---------- dates: plain "YYYY-MM-DD" arithmetic, no clock ---------- */

const DAY = 864e5;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const utc = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
export const addDays = (ymd: string, n: number) => new Date(utc(ymd) + n * DAY).toISOString().slice(0, 10);
export const mondayOf = (ymd: string) => addDays(ymd, -((new Date(utc(ymd)).getUTCDay() + 6) % 7));
/** "4 Nov" */
export const shortDay = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]}`;
/** "4 Nov 2026" */
export const longDay = (ymd: string) => `${shortDay(ymd)} ${ymd.slice(0, 4)}`;
export const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

export type PresetKey = "this_week" | "last_week" | "this_month" | "last_30" | "this_fy" | "custom";
export const PRESETS: { key: PresetKey; label: string }[] = [
  { key: "this_week", label: "This week" },
  { key: "last_week", label: "Last week" },
  { key: "this_month", label: "This month" },
  { key: "last_30", label: "Last 30 days" },
  { key: "this_fy", label: "This financial year" },
  { key: "custom", label: "Custom" },
];
/** The days a preset covers, counted from the farm's today (which the server sends). */
export function presetRange(key: Exclude<PresetKey, "custom">, today: string): { from: string; to: string } {
  const monday = mondayOf(today);
  switch (key) {
    case "this_week":
      return { from: monday, to: today };
    case "last_week":
      return { from: addDays(monday, -7), to: addDays(monday, -1) };
    case "this_month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "last_30":
      return { from: addDays(today, -29), to: today };
    case "this_fy": {
      // the Indian financial year runs April to March
      const y = Number(today.slice(0, 4));
      return { from: `${Number(today.slice(5, 7)) >= 4 ? y : y - 1}-04-01`, to: today };
    }
  }
}

/* ---------- numbers ---------- */

export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const count = (v: unknown) => (num(v) ?? 0).toLocaleString("en-IN");
/** Rupees with paise, for tables an accountant reads. */
export const money = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const pctText = (v: unknown) => (num(v) === null ? "–" : `${num(v)}%`);
export const dash = (v: unknown, suffix = "") => (num(v) === null ? "–" : `${(num(v) as number).toLocaleString("en-IN")}${suffix}`);

const STATUS_LABEL: Record<string, string> = {
  open: "Open", in_production: "In production", part_sent: "Part sent", sent: "Sent", closed: "Closed", short_closed: "Short-closed",
};
const STATUS_PILL: Record<string, string> = {
  "On time": "pill-ok", Late: "pill-urg", "Not due yet": "", Yes: "pill-ok", No: "",
  open: "pill-info", in_production: "pill-pri", part_sent: "pill-att", sent: "pill-pri", closed: "pill-ok", short_closed: "",
};

export function cellText(v: Cell, type: ColumnType): string {
  if (v === null || v === "") return "–";
  if (typeof v === "string") return type === "date" ? longDay(v) : STATUS_LABEL[v] ?? v;
  switch (type) {
    case "money": return money(v);
    case "pct": return `${v}%`;
    case "kg": return `${v.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kg`;
    case "hours": return `${v.toLocaleString("en-IN")} h`;
    default: return v.toLocaleString("en-IN");
  }
}

/* ---------- building blocks ---------- */

export function Card({ title, sub, action, children, className = "" }: { title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card flex flex-col min-w-0 ${className}`}>
      <div className="flex items-start gap-3 px-5 pt-4 pb-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-[14px] font-semibold tracking-tight">{title}</h2>
          {sub && <p className="text-[12.5px] text-mut mt-0.5">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="px-5 pb-5 flex-1 flex flex-col justify-center">{children}</div>
    </section>
  );
}

export interface KpiDef { icon: string; label: string; value: ReactNode; hint?: ReactNode; tone?: "pri" | "ok" | "att" | "urg"; bar?: number | null }
export function Kpi({ icon, label, value, hint, tone = "pri", bar }: KpiDef) {
  const chip = { pri: "bg-pri/10 text-pri", ok: "bg-ok/12 text-okfg", att: "bg-att/15 text-attfg", urg: "bg-urg/12 text-urgfg" }[tone];
  const fill = { pri: "var(--pri)", ok: "var(--ok)", att: "var(--att)", urg: "var(--urg)" }[tone];
  return (
    <div className="card p-4 flex flex-col gap-2.5 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className={`grid place-items-center w-8 h-8 rounded-lg flex-none ${chip}`}><Icon name={icon} size={16} /></span>
        <span className="text-[13px] font-medium text-mut truncate">{label}</span>
      </div>
      <div className="text-[26px] font-semibold leading-none tracking-tight tabular-nums truncate">{value}</div>
      {bar !== undefined && bar !== null && <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, bar))}%`, background: fill }} /></div>}
      {hint && <div className="text-[12px] text-mut truncate">{hint}</div>}
    </div>
  );
}
export const KpiRow = ({ items }: { items: KpiDef[] }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{items.map((k) => <Kpi key={k.label} {...k} />)}</div>
);

export function Skeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse" aria-busy="true" aria-label="Loading report">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-[112px] bg-s2" />)}</div>
      <div className="grid lg:grid-cols-2 gap-4"><div className="card h-[300px] bg-s2" /><div className="card h-[300px] bg-s2" /></div>
      <div className="card h-[220px] bg-s2" />
    </div>
  );
}

export const ErrorBanner = ({ children }: { children: ReactNode }) => (
  <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg">{children}</div>
);

/** A sortable table of the report's rows; click a heading to sort, again to flip. */
export function DataTable({ table, action, empty }: { table: Table; action?: ReactNode; empty: ReactNode }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = needle ? table.rows.filter((r) => Object.values(r).some((v) => String(v ?? "").toLowerCase().includes(needle))) : [...table.rows];
    if (!sort) return list;
    return list.sort((a, b) => {
      const x = a[sort.key], y = b[sort.key];
      if (x === y) return 0;
      if (x === null || x === "") return 1; // empty cells stay at the bottom either way
      if (y === null || y === "") return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [table.rows, sort, q]);
  const right = (t: ColumnType) => t !== "text" && t !== "date";
  const flip = (key: string) => setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }));
  return (
    <section className="card min-w-0">
      <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b border-line">
        <h2 className="text-[14px] font-semibold tracking-tight">Details</h2>
        <span className="text-[12.5px] text-mut tabular-nums">{rows.length} {rows.length === 1 ? "row" : "rows"}</span>
        <div className="ml-auto flex items-center gap-2">
          {table.rows.length > 8 && (
            <input className="inp !h-[30px] !w-44 !text-[13px]" placeholder="Filter rows" aria-label="Filter rows" value={q} onChange={(e) => setQ(e.target.value)} />
          )}
          {action}
        </div>
      </div>
      {table.rows.length === 0 ? (
        <div className="px-6 py-10 text-center text-[13.5px] text-mut">{empty}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                {table.columns.map((c) => {
                  const on = sort?.key === c.key;
                  return (
                    <th key={c.key} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={right(c.type) ? "!text-right" : ""}>
                      <button type="button" onClick={() => flip(c.key)} className={`inline-flex items-center gap-1 uppercase tracking-[0.07em] hover:text-fg ${on ? "text-fg" : ""}`}>
                        {c.label}
                        <span aria-hidden="true" className={`text-[9px] ${on ? "" : "opacity-30"}`}>{on ? (sort.dir === 1 ? "▲" : "▼") : "▲▼"}</span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {table.columns.map((c, ci) => {
                    const v = r[c.key];
                    const pill = typeof v === "string" && v in STATUS_PILL && c.type === "text" && ci > 0;
                    return (
                      <td key={c.key} className={`${right(c.type) ? "text-right tabular-nums" : ""} ${ci === 0 ? "font-medium" : ""} ${v === null || v === "" ? "text-dim" : ""} whitespace-nowrap`}>
                        {pill ? <span className={`pill ${STATUS_PILL[v as string]}`}>{cellText(v, c.type)}</span> : cellText(v, c.type)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={table.columns.length} className="text-center text-mut !py-8">No rows match &ldquo;{q}&rdquo;.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** "How these numbers are worked out": the notes the API sends with each report. */
export function Notes({ notes }: { notes: string[] }) {
  if (!notes.length) return null;
  return (
    <details className="card px-5 py-3 text-[13px] group">
      <summary className="cursor-pointer font-medium flex items-center gap-2 list-none">
        <Icon name="chev" size={14} className="transition-transform group-open:rotate-90 text-mut" />How these numbers are worked out
      </summary>
      <ul className="mt-2 ml-6 list-disc flex flex-col gap-1.5 text-mut">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
    </details>
  );
}
