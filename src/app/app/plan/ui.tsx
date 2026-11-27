import type { ReactNode } from "react";
import { Icon } from "@/components/icons";

/* ---------- API shapes (backend/src/plan) ---------- */

export interface Allocation {
  kind: "order" | "shelf"; orderId: string | null; orderRef: string; client: string;
  qty: number; printed: number; dueDate: string | null; late: boolean;
}
export interface Row {
  id: string; printerId: string; itemId: string; item: string; variant: string;
  plates: number; pieces: number; piecesPerPlate: number; minutesPerPlate: number; estHours: number;
  printedPieces: number; status: "planned" | "part_done" | "done" | "carried" | "failed";
  locked: boolean; carriedCount: number; carriedFlag: boolean; eveningStart: boolean;
  filament: string; why: string[]; allocations: Allocation[];
}
export interface PlanPrinter {
  id: string; name: string; model: string; hasAMS: boolean; location: string; state: string;
  capacityHours: number; capacityLearned: boolean; plannedHours: number; rows: Row[];
}
export interface PlanInfo {
  id: string; status: "draft" | "published"; generatedAt: string; generatedBy: string;
  publishedAt: string | null; publishedBy: string; capacityUsedPct: number;
}
export interface NotFit {
  kind: "order" | "shelf"; demandId: string; orderRef: string; client: string; itemName: string;
  qty: number; dueDate: string | null; reason: string; fix: string; code: string;
}
export interface AtRisk { orderId: string; orderRef: string; client: string; dueDate: string; text: string; reason: string }
export interface Overview {
  week: string; weekEnd: string; currentWeek: string; today: string; isPast: boolean; multiLocation: boolean; canEdit: boolean;
  draft: PlanInfo | null; published: PlanInfo | null; showing: "draft" | "published" | null;
  kpis: { capacityUsedPct: number; atRisk: number; notFit: number; unconfirmedHarvests: number; plannedPieces: number; printedPieces: number };
  printers: PlanPrinter[]; orphanRows: Row[]; notFit: NotFit[]; atRisk: AtRisk[];
  setup: { printers: number; openOrders: number; notOnPlanOrders: number; itemsWithoutProfile: number; shelfConnected: boolean };
}

export interface Job {
  id: string; printerId: string; printer: string; location: string; jobName: string;
  itemId: string | null; item: string | null; newFileName: boolean; planRowId: string | null;
  startedAt: string; endedAt: string | null; minutes: number;
  result: "printing" | "done" | "failed" | "unknown"; stoppedAtPct: number | null; failureReason: string;
  countedPieces: number; good: number | null; bad: number | null; badReason: string;
  harvestedAt: string | null; harvestedBy: string; confirmed: boolean; gramsUsed: number; filament: string;
}
export interface OrderOption { orderLineId: string; orderId: string; orderRef: string; client: string; dueDate: string; left: number }
export interface Sheet extends Job {
  ready: boolean; waitingMinutes: number; nextJob: string | null; orderOptions: OrderOption[];
  countsToward: { kind: "order" | "shelf"; orderLineId: string | null; orderRef: string; client: string; dueDate: string | null; room: number } | null;
}
export interface HarvestBoard {
  ready: Sheet[]; unconfirmed: Sheet[]; failed: Job[]; recent: Job[];
  badReasons: string[]; failureReasons: string[]; noFilamentLine: number; shelfConnected: boolean;
}
export interface FileName {
  jobName: string; jobs: number; lastSeenAt: string; printer: string;
  guess: { itemId: string; variant: string } | null; piecesPerPlate: number | null;
}
export interface FileNames { names: FileName[]; catalog: { id: string; name: string; variants: string[] }[] }

export interface Profile {
  id: string; itemId: string; variant: string; piecesPerPlate: number;
  minutesPerPlate: number; minutesPerPlateStart: number; minutesSamples: number; gramsPerPiece: number;
  filamentLine: { material: string; brand: string; colour: string };
  multiColour: { material: string; brand: string; colour: string; grams: number }[];
  needsAMS: boolean; allowedModels: string[];
}
export interface ProfileRow { itemId: string; item: string; variant: string; profile: Profile | null; inherited: Profile | null }
export interface Profiles {
  rows: ProfileRow[]; missing: number; models: string[]; canEdit: boolean;
  filamentLines: { material: string; brand: string; colour: string }[];
}
export interface Review {
  week: string; done: boolean; doneAt: string | null; doneBy: string; unconfirmed: Sheet[]; badReasons: string[];
  lastWeek: {
    week: string;
    /** Left out when nothing was watched that week. */
    idle?: Idle;
    printers: { printerId: string; printer: string; done: number; failed: number; unknown: number; busyHours: number; idle?: Idle | null }[];
  };
}
/** Idle time seen inside working hours; the idle figures are null when nothing was watched. */
export interface Idle {
  idleHours: number | null; waitingToHarvestHours: number | null; idleWorkPlannedHours: number | null; idleNothingPlannedHours: number | null;
  observedHours: number; offlineHours: number; workingHours: number; observedPct: number | null;
}

/* ---------- formatting ---------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11-05" -> "5 Nov". Calendar days are plain strings, so no time zone can shift them. */
export const dayLabel = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]}`;
export const addDaysYmd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const hours = (h: number) => `${Math.round(h * 10) / 10} h`;
export const duration = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);
export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "–";
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const filamentText = (f: { material: string; brand: string; colour: string }) => [f.material, f.brand, f.colour].filter(Boolean).join(" ");

export const ROW_STATUS: Record<Row["status"], { label: string; pill: string }> = {
  planned: { label: "Planned", pill: "" },
  part_done: { label: "Part done", pill: "pill-pri" },
  done: { label: "Done", pill: "pill-ok" },
  carried: { label: "Carried over", pill: "pill-att" },
  failed: { label: "Failed, back on plan", pill: "pill-urg" },
};
export const JOB_RESULT: Record<Job["result"], { label: string; pill: string }> = {
  printing: { label: "Printing", pill: "pill-pri" },
  done: { label: "Finished", pill: "pill-ok" },
  failed: { label: "Failed", pill: "pill-urg" },
  unknown: { label: "Ended unseen", pill: "pill-att" },
};
export const PRINTER_STATE: Record<string, { label: string; pill: string }> = {
  printing: { label: "Printing", pill: "pill-pri" },
  paused: { label: "Paused", pill: "pill-att" },
  harvest: { label: "Ready to harvest", pill: "pill-att" },
  failed: { label: "Failed", pill: "pill-urg" },
  offline: { label: "Offline", pill: "" },
  idle: { label: "Idle", pill: "pill-ok" },
};

/* ---------- small building blocks ---------- */

export function ErrorBox({ text }: { text: string }) {
  return text ? <p role="alert" className="text-sm text-urgfg">{text}</p> : null;
}
export function Banner({ text }: { text: string }) {
  return text ? <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg">{text}</div> : null;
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
  title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string;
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

/** Printed of planned, as a thin bar with the numbers beside it. */
export function Progress({ done, of, className = "" }: { done: number; of: number; className?: string }) {
  const pct = of > 0 ? Math.min(100, Math.round((done / of) * 100)) : 0;
  return (
    <div className={`flex items-center gap-2 ${className}`} title={`${done} of ${of} pieces printed`}>
      <div className="bar flex-1 min-w-[48px]"><i style={{ width: `${pct}%`, background: pct >= 100 ? "var(--ok)" : undefined }} /></div>
      <span className="text-[12.5px] tabular-nums text-mut whitespace-nowrap">{done} / {of}</span>
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 animate-pulse" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-24 rounded-[10px] bg-s3" />)}
    </div>
  );
}
