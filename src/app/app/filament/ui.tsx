import type { ReactNode } from "react";
import { Icon } from "@/components/icons";

/* ---------- API shapes (backend/src/filament) ---------- */

export interface Loc { id: string; name: string; city: string; isDefault: boolean; active: boolean }
export interface Line {
  id: string; locationId: string; locationName: string; name: string;
  material: string; brand: string; colour: string; colourHex: string;
  spoolKg: number; safetyPct: number; active: boolean; hasOpening: boolean;
  kgOnHand: number; spools: number; pricePerKgLatest: number | null;
  lastCountAt: string | null; lastCountDiffKg: number | null; countMismatch: boolean; countOverdue: boolean;
  avgWeeklyUseKg: number; daysLeft: number | null; planNeedKg: number; buyPointKg: number;
  buy: boolean; buyKg: number; buySpools: number; supplierId: string | null;
}
export interface Overview {
  locations: Loc[];
  settings: { safetyPct: number; countDays: number; countMismatchPct: number; openSpoolFraction: { full: number; half: number; low: number } };
  lines: Line[];
  kpis: {
    kgOnHand: number; lines: number; linesToBuy: number; countOverdueLines: number; countMismatchLines: number;
    usedKgThisMonth: number; wasteKgThisMonth: number; wastePctThisMonth: number; spendThisMonth: number; unconfirmedBills: number;
  };
}
export interface Supplier { id: string; name: string; contact: string; leadTimeDays: number; active: boolean }
export interface BillLine { lineId: string; name: string; colourHex: string; kg: number; pricePerKg: number; amount: number }
export interface Bill {
  id: string; supplierId: string; supplierName: string; invoiceNo: string; date: string;
  locationId: string; locationName: string; lines: BillLine[]; kg: number; subtotal: number; gst: number; total: number;
  status: "uploaded" | "confirmed"; confirmedAt: string | null;
}
export interface BuyGroup {
  supplierId: string | null; supplierName: string | null; supplierContact: string; leadTimeDays: number | null;
  totalKg: number; estimatedCost: number; message: string;
  lines: { lineId: string; name: string; colourHex: string; spoolKg: number; kgOnHand: number; daysLeft: number | null; buyPointKg: number; buyKg: number; buySpools: number; pricePerKgLatest: number | null }[];
}
export interface BuyLocation { locationId: string; locationName: string; totalKg: number; groups: BuyGroup[] }
export interface Move {
  id: string; lineId: string; lineName: string; type: "opening" | "purchase" | "used" | "waste" | "count_adjust";
  kg: number; at: string; byName: string; refType: string; note: string; expectedKg: number | null;
}
export interface UsageRow {
  lineId: string; name: string; colourHex: string; locationId: string; locationName: string;
  usedKg: number; wasteKg: number; wastePct: number; boughtKg: number; spend: number;
  priceTrend: { date: string; pricePerKg: number; invoiceNo: string }[];
}
export interface Usage {
  totals: { usedKg: number; wasteKg: number; wastePct: number; spend: number };
  rows: UsageRow[];
  byLocation: { locationId: string; locationName: string; usedKg: number; wasteKg: number; wastePct: number }[];
  days: { day: string; usedKg: number; wasteKg: number }[];
}

/* ---------- formatting ---------- */

export const num = (n: number, digits = 2) => n.toLocaleString("en-IN", { maximumFractionDigits: digits });
export const kg = (n: number) => `${num(n)} kg`;
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
/** Today (or n days from it) as YYYY-MM-DD in the browser's own time. Call from handlers or lazy initialisers only. */
export function isoDay(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const MOVE_LABEL: Record<Move["type"], { label: string; pill: string }> = {
  opening: { label: "Opening", pill: "pill-info" },
  purchase: { label: "Purchase", pill: "pill-ok" },
  used: { label: "Used", pill: "pill-pri" },
  waste: { label: "Waste", pill: "pill-att" },
  count_adjust: { label: "Count adjust", pill: "" },
};

/* ---------- small building blocks ---------- */

/** The filament's own colour. The one place a non-token colour is allowed, because it is data. */
export function Swatch({ hex, size = 12 }: { hex: string; size?: number }) {
  return (
    <span aria-hidden="true" className="inline-block rounded-full border border-line bg-s3 flex-none"
      style={{ width: size, height: size, ...(hex ? { background: hex } : {}) }} />
  );
}

export function ErrorBox({ text }: { text: string }) {
  return text ? <p role="alert" className="text-sm text-urgfg">{text}</p> : null;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 min-w-0">
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-dim">{hint}</span>}
    </label>
  );
}

export function Empty({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="card p-10 text-center flex flex-col items-center gap-3">
      <span className="grid place-items-center w-12 h-12 rounded-xl bg-pri/12 text-pri"><Icon name={icon} size={24} /></span>
      <h2 className="font-semibold text-lg">{title}</h2>
      <p className="text-mut max-w-md text-[13.5px]">{text}</p>
      {action}
    </div>
  );
}

export function Kpi({ icon, label, value, hint, tone = "pri", children }: {
  icon: string; label: string; value: ReactNode; hint?: ReactNode; tone?: "pri" | "ok" | "att" | "urg"; children?: ReactNode;
}) {
  const chip = { pri: "bg-pri/10 text-pri", ok: "bg-ok/12 text-okfg", att: "bg-att/15 text-attfg", urg: "bg-urg/12 text-urgfg" }[tone];
  return (
    <div className="card p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className={`grid place-items-center w-8 h-8 rounded-lg flex-none ${chip}`}><Icon name={icon} size={16} /></span>
        <span className="text-[13px] font-medium text-mut truncate">{label}</span>
      </div>
      <div className="flex items-end gap-2 flex-wrap">
        <span className="text-[26px] font-semibold leading-none tracking-tight tabular-nums">{value}</span>
        {hint && <span className="text-[12.5px] text-mut pb-0.5">{hint}</span>}
      </div>
      {children && <div className="mt-auto text-[12px] text-dim">{children}</div>}
    </div>
  );
}

export function Card({ title, sub, action, children, className = "" }: {
  title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`card flex flex-col min-w-0 ${className}`}>
      <div className="flex flex-wrap items-start gap-3 px-5 pt-4 pb-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-[14px] font-semibold tracking-tight">{title}</h2>
          {sub && <p className="text-[12.5px] text-mut mt-0.5">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Smooth line through points (same curve as the Home dashboard's charts). */
export function smooth(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

export function Sparkline({ values, color = "var(--pri)" }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 22 - ((v - min) / (max - min || 1)) * 18] as [number, number]);
  return (
    <svg viewBox="0 0 100 26" preserveAspectRatio="none" className="w-20 h-6" aria-hidden="true">
      <path d={smooth(pts)} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  );
}
