"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";

/* ---------- types shared by Orders and Stock & delivery ---------- */

export interface Markers { ordered: number; printed: number; sent: number; delivered: number; billed: number; paid: number }
export interface LocationInfo { id: string; name: string; city: string; courier: "shiprocket" | "local"; autoDelivered: boolean; deliveryDays: number; isDefault: boolean }
export interface ClientLite { id: string; name: string; defaultOrderType: "small" | "bulk"; active: boolean }
export interface ItemLite { id: string; name: string; variants: string[]; aliases: string[]; clientId: string | null; active: boolean }
export interface Share { text: string; contactName: string; phone: string; whatsappOptIn: boolean; waLink: string | null }

export const ORDER_STATUS: Record<string, { label: string; pill: string }> = {
  draft: { label: "Draft", pill: "" },
  open: { label: "Open", pill: "" },
  in_production: { label: "In production", pill: "pill-pri" },
  part_sent: { label: "Part sent", pill: "pill-info" },
  sent: { label: "Sent", pill: "pill-info" },
  closed: { label: "Closed", pill: "pill-ok" },
  short_closed: { label: "Short-closed", pill: "pill-att" },
  cancelled: { label: "Cancelled", pill: "pill-urg" },
};
export const ACTIVE = ["open", "in_production", "part_sent", "sent"];

export const DELIVERY_STATUS: Record<string, { label: string; pill: string }> = {
  booked: { label: "Booked", pill: "" },
  picked_up: { label: "Picked up", pill: "pill-info" },
  in_transit: { label: "In transit", pill: "pill-pri" },
  out_for_delivery: { label: "Out for delivery", pill: "pill-pri" },
  delivered: { label: "Delivered", pill: "pill-ok" },
  returned: { label: "Returned", pill: "pill-urg" },
};
/** The step a courier parcel usually takes next. */
export const NEXT_STEP: Record<string, string | undefined> = {
  booked: "picked_up",
  picked_up: "in_transit",
  in_transit: "out_for_delivery",
  out_for_delivery: "delivered",
};

export const STAGES = [
  { key: "printed", label: "Printed" },
  { key: "sent", label: "Sent" },
  { key: "delivered", label: "Delivered" },
  { key: "billed", label: "Billed" },
  { key: "paid", label: "Paid" },
] as const;

/* ---------- dates: the API speaks "YYYY-MM-DD" ---------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const utc = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
/** "4 Nov", with the year when it is not this year. */
export function fmtDay(day: string | null | undefined, today?: string) {
  if (!day) return "–";
  const base = `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
  return today && today.slice(0, 4) !== day.slice(0, 4) ? `${base} ${day.slice(0, 4)}` : base;
}
export const daysBetween = (a: string, b: string) => Math.round((utc(a) - utc(b)) / 864e5);
export const addDays = (day: string, n: number) => new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);
export function fmtStamp(iso: string | null | undefined) {
  if (!iso) return "–";
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export const itemLabel = (item: string, variant: string) => (variant ? `${item} (${variant})` : item);
export const pcs = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "pc" : "pcs"}`;

/* ---------- small building blocks ---------- */

export function Kpi({ icon, label, value, hint, tone = "pri" }: {
  icon: string; label: string; value: ReactNode; hint?: ReactNode; tone?: "pri" | "ok" | "att" | "urg";
}) {
  const chip = { pri: "bg-pri/10 text-pri", ok: "bg-ok/12 text-okfg", att: "bg-att/15 text-attfg", urg: "bg-urg/12 text-urgfg" }[tone];
  return (
    <div className="card p-4 flex items-center gap-3.5 min-w-0">
      <span className={`grid place-items-center w-9 h-9 rounded-lg flex-none ${chip}`}><Icon name={icon} size={18} /></span>
      <div className="min-w-0">
        <div className="text-[22px] font-semibold leading-none tracking-tight tabular-nums">{value}</div>
        <div className="text-[12.5px] text-mut mt-1.5 truncate">{label}{hint && <span className="text-dim"> · {hint}</span>}</div>
      </div>
    </div>
  );
}

export function KpiSkeleton() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((i) => <div key={i} className="card h-[70px] animate-pulse !bg-s2" />)}
    </div>
  );
}

export function Banner({ text, tone = "urg" }: { text: string; tone?: "urg" | "att" }) {
  if (!text) return null;
  return (
    <div role="alert" className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${tone === "urg" ? "border-urg/40 bg-urg/10 text-urgfg" : "border-att/40 bg-att/10 text-attfg"}`}>
      {text}
    </div>
  );
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-mut">{hint}</span>}
    </label>
  );
}

export function Empty({ icon, title, text, action }: { icon: string; title: string; text: ReactNode; action?: ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center flex flex-col items-center gap-2.5">
      <span className="grid place-items-center w-12 h-12 rounded-xl bg-pri/10 text-pri"><Icon name={icon} size={24} /></span>
      <h2 className="font-semibold text-[16px] mt-1">{title}</h2>
      <p className="text-mut text-[13.5px] max-w-md">{text}</p>
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Shown when a brand-new farm has no clients or items to pick from yet. */
export function NeedsCrm({ clients, items, what }: { clients: number; items: number; what: string }) {
  const missing = clients === 0 && items === 0 ? "clients and catalog items" : clients === 0 ? "clients" : "catalog items";
  return (
    <Empty
      icon="users"
      title={`Add your ${missing} first`}
      text={<>{what} point at a client and at items from your catalog. Add them once under Clients &amp; CRM, then come back here.</>}
      action={<Link href="/app/crm" className="btn btn-pri"><Icon name="arrow" size={16} />Open Clients &amp; CRM</Link>}
    />
  );
}

/** One of the five markers: pieces out of ordered, as a thin bar. */
export function MarkerCell({ label, value, total }: { label: string; value: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div title={`${label}: ${value} of ${total} pieces`} className="min-w-[58px]">
      <div className="h-1.5 rounded-full bg-s3 overflow-hidden">
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: pct >= 100 ? "var(--ok)" : "var(--pri)" }} />
      </div>
      <div className="text-[11.5px] tabular-nums text-mut mt-1">{value}<span className="text-dim">/{total}</span></div>
    </div>
  );
}

export function DuePill({ due, today, status, risk }: { due: string; today: string; status: string; risk: string | null }) {
  if (!ACTIVE.includes(status)) return <span className="text-mut tabular-nums">{fmtDay(due, today)}</span>;
  const d = daysBetween(due, today);
  const text = d < 0 ? `${-d}d late` : d === 0 ? "Today" : d === 1 ? "Tomorrow" : `${d} days`;
  return (
    <span className={`pill ${risk === "urgent" ? "pill-urg" : risk === "attention" ? "pill-att" : ""}`} title={`Due ${fmtDay(due, today)}`}>{text}</span>
  );
}

const openDialogs: symbol[] = [];

/** Centered dialog (or a right-hand drawer) wide enough for tables. Escape and the backdrop close it. */
export function Dialog({ title, sub, onClose, children, size = "md", drawer = false, footer }: {
  title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; size?: "sm" | "md" | "lg"; drawer?: boolean; footer?: ReactNode;
}) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    // Dialogs can sit on top of the order drawer: Escape closes only the top one.
    const me = Symbol("dialog");
    openDialogs.push(me);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && openDialogs[openDialogs.length - 1] === me) close.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openDialogs.splice(openDialogs.indexOf(me), 1);
    };
  }, []);
  const width = { sm: "sm:w-[460px]", md: "sm:w-[640px]", lg: "sm:w-[860px]" }[size];
  return (
    <div className={`fixed inset-0 z-50 flex ${drawer ? "justify-end" : "items-end sm:items-center justify-center"}`}>
      <div className="absolute inset-0 bg-black/55 fade" onClick={onClose} />
      <div
        role="dialog" aria-modal="true"
        className={`relative flex flex-col bg-s1 border-line w-full ${width} max-w-full ${drawer ? "slide-l h-full border-l" : "rise max-h-[92vh] border rounded-t-xl sm:rounded-[10px]"}`}
      >
        <div className="flex items-start gap-3 px-5 py-4 border-b border-line flex-none">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-[15px] leading-tight">{title}</h2>
            {sub && <div className="text-[12.5px] text-mut mt-1">{sub}</div>}
          </div>
          <button onClick={onClose} aria-label="Close" className="grid place-items-center w-8 h-8 -mr-1.5 rounded-lg text-mut hover:bg-s2 hover:text-fg flex-none">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex-none flex flex-wrap items-center gap-2 px-5 py-3 border-t border-line bg-s2/40">{footer}</div>}
      </div>
    </div>
  );
}

/** A prepared message: preview, copy, open in WhatsApp. A person always taps Send. */
export function MessageBox({ share, children }: { share: Share; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed rounded-lg border border-line bg-s2/60 px-3.5 py-3">{share.text}</pre>
      <p className="text-[12.5px] text-mut">
        {share.phone
          ? <>Goes to <span className="text-fg font-medium">{share.contactName}</span> (+{share.phone}){!share.whatsappOptIn && <span className="text-attfg"> · no WhatsApp opt-in recorded for this contact</span>}</>
          : <>This client has no contact with a phone number. <Link href="/app/crm" className="text-pri hover:underline">Add one in Clients &amp; CRM</Link>, or copy the text.</>}
      </p>
      <div className="flex flex-wrap gap-2">
        {share.waLink && (
          <a href={share.waLink} target="_blank" rel="noopener noreferrer" className="btn btn-pri btn-sm"><Icon name="chat" size={15} />Open WhatsApp</a>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}><Icon name={copied ? "check" : "orders"} size={15} />{copied ? "Copied" : "Copy text"}</button>
        {children}
      </div>
    </div>
  );
}

/** Search-as-you-type picker over the catalog: matches name, variant and alias. */
export function ItemPicker({ items, value, onPick, autoFocus }: {
  items: ItemLite[]; value: string; onPick: (item: ItemLite | null) => void; autoFocus?: boolean;
}) {
  const picked = items.find((i) => i.id === value);
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const shown = text ?? picked?.name ?? "";
  const needle = (text ?? "").trim().toLowerCase();
  const matches = items
    .filter((i) => !needle || [i.name, ...i.variants, ...i.aliases].some((v) => v.toLowerCase().includes(needle)))
    .slice(0, 8);
  const choose = (i: ItemLite) => { onPick(i); setText(null); setOpen(false); };
  return (
    <div className="relative min-w-0">
      <input
        className="inp" placeholder="Search the catalog" value={shown} autoFocus={autoFocus} aria-label="Item"
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => { setOpen(false); setText(null); }, 150)}
        onChange={(e) => { setText(e.target.value); setOpen(true); if (picked) onPick(null); }}
        onKeyDown={(e) => { if (e.key === "Enter" && open && matches.length) { e.preventDefault(); choose(matches[0]); } }}
      />
      {open && (
        <ul className="absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-s1 shadow-[var(--shadow-lg)] py-1">
          {matches.length === 0 && <li className="px-3 py-2 text-[13px] text-mut">Nothing in the catalog matches.</li>}
          {matches.map((i) => (
            <li key={i.id}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); choose(i); }} className="w-full text-left px-3 py-1.5 hover:bg-s2 flex items-baseline gap-2">
                <span className="text-[13.5px] font-medium">{i.name}</span>
                {i.variants.length > 0 && <span className="text-[12px] text-mut truncate">{i.variants.join(" · ")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
