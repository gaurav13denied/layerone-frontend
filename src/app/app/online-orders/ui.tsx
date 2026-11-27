import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";

/* ---------- API shapes (backend/src/shop) ---------- */

export interface Loc { id: string; name: string; city: string; isDefault: boolean; active: boolean }
export interface CatalogItem { id: string; name: string; variants: string[] }
export interface Channel {
  id: string; kind: string; group: string; label: string; accountName: string;
  status: "manual" | "connected" | "error"; apiConnected: boolean; lastSyncAt: string | null;
  active: boolean; listings: number; openOrders: number;
}
export interface Listing {
  id: string; channelId: string; channelKind: string; channelLabel: string; channelName: string;
  sku: string; title: string; itemId: string; itemName: string; variant: string;
  piecesPerUnit: number; price: number; active: boolean;
}
export interface Restock { id: string; pieces: number; status: "requested" | "planned" | "done" }
export interface ShelfLoc {
  locationId: string; locationName: string; onShelf: number; minStock: number;
  low: boolean; restockPieces: number; restock: Restock | null;
}
export interface ShelfRow {
  key: string; itemId: string; itemName: string; variant: string; label: string; archived: boolean;
  onShelf: number; minStock: number; low: boolean; needsRestock: boolean;
  channels: { id: string; kind: string; label: string; accountName: string }[];
  locations: ShelfLoc[];
}
export interface Overview {
  kpis: { toPack: number; dispatchToday: number; lowShelf: number; soldThisWeek: number; channels: number };
  channelKinds: { key: string; label: string }[];
  channels: Channel[];
  listings: Listing[];
  shelf: ShelfRow[];
  items: CatalogItem[];
  locations: Loc[];
  multiLocation: boolean;
}
export type OrderStatus = "to_pack" | "packed" | "shipped" | "delivered" | "cancelled" | "returned";
export interface OrderLine { listingId: string; sku: string; title: string; itemName: string; variant: string; qty: number; price: number; pieces: number }
export interface Order {
  id: string; channelId: string; channelKind: string; channelLabel: string; channelName: string; group: string;
  externalId: string; orderedAt: string; dispatchBy: string; dispatchDue: "late" | "today" | null; buyerCity: string;
  lines: OrderLine[]; value: number; pieces: number; status: OrderStatus; notOnShelf: boolean; canPackAt: string[];
  locationId: string | null; locationName: string; packedByName: string;
  cancelReason: string; returnCheck: "" | "pending" | "restocked" | "discarded"; needsBill: boolean; alreadyEntered?: boolean;
}
export interface Move { id: string; type: "harvest" | "pack" | "count" | "return"; qty: number; at: string; note: string; locationName: string; byName: string }

/* ---------- labels ---------- */

export const STATUS: Record<OrderStatus, { label: string; pill: string }> = {
  to_pack: { label: "To pack", pill: "pill-att" },
  packed: { label: "Packed", pill: "pill-info" },
  shipped: { label: "Shipped", pill: "pill-pri" },
  delivered: { label: "Delivered", pill: "pill-ok" },
  cancelled: { label: "Cancelled", pill: "" },
  returned: { label: "Returned", pill: "pill-urg" },
};
export const GROUP_LABEL: Record<string, string> = { amazon: "Amazon", flipkart: "Flipkart", website: "Website", other: "Other" };
const GROUP_PILL: Record<string, string> = { amazon: "pill-att", flipkart: "pill-info", website: "pill-pri", other: "" };
const groupOfKind = (kind: string) => (kind === "shopify" || kind === "woocommerce" ? "website" : kind);
export const MOVE_LABEL: Record<Move["type"], { label: string; pill: string }> = {
  harvest: { label: "Printed", pill: "pill-ok" },
  pack: { label: "Packed", pill: "pill-pri" },
  count: { label: "Count adjust", pill: "pill-att" },
  return: { label: "Return", pill: "pill-info" },
};
/** What a channel's status really means. Only "manual" exists until a marketplace API is connected. */
export const channelStatus = (c: Channel) =>
  c.apiConnected ? { label: "API connected", pill: "pill-ok" } : { label: "Manual entry · API not connected", pill: "" };

/* ---------- formatting ---------- */

export const num = (n: number) => n.toLocaleString("en-IN");
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const dateTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
/** A value for <input type="datetime-local">, `hours` from now in the browser's own time. Handlers and lazy initialisers only. */
export function localInput(hours = 0) {
  const d = new Date(Date.now() + hours * 3_600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ---------- small building blocks ---------- */

export function ChannelBadge({ kind, label, title }: { kind: string; label: string; title?: string }) {
  return <span className={`pill ${GROUP_PILL[groupOfKind(kind)] ?? ""}`} title={title}>{label}</span>;
}

export function ErrorBox({ text }: { text: string }) {
  return text ? <p role="alert" className="text-sm text-urgfg">{text}</p> : null;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-dim">{hint}</span>}
    </label>
  );
}

export function Empty({ icon, title, text, action }: { icon: string; title: string; text: ReactNode; action?: ReactNode }) {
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

/** Segmented filter, the same control as on the other screens. */
export function Segments<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 p-1 rounded-lg bg-s1 border border-line overflow-x-auto max-w-full">
      {options.map(([k, label]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k}
          className={`h-7 px-3 rounded-md text-[12.5px] font-medium whitespace-nowrap ${value === k ? "bg-pri text-priink" : "text-mut hover:text-fg"}`}>{label}</button>
      ))}
    </div>
  );
}

/** Runs one save: tracks busy and error, calls `onDone` when it worked. */
export function useSave<T = unknown>(onDone: (result: T) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (work: () => Promise<T>) => {
    setBusy(true);
    setError("");
    try {
      onDone(await work());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}
