"use client";

/* Types, formatters and small building blocks shared by the CRM list and the client page. */

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";

export interface Client {
  id: string; name: string; legalName: string; gstin: string; state: string; billingAddress: string;
  shippingAddresses: string[]; defaultOrderType: "small" | "bulk"; paymentTermsDays: number;
  tags: string[]; source: string; notes: string; active: boolean; contactCount: number;
}
export interface Contact {
  id: string; name: string; role: string; phone: string;
  whatsappOptIn: boolean; receivesUpdates: boolean; receivesBills: boolean;
}
export interface ClientDetail extends Client { contacts: Contact[] }

export interface FollowUp {
  id: string; clientId: string; client: string; title: string; ownerId: string; ownerName: string;
  dueDate: string; done: boolean; doneAt: string | null; doneBy: string; overdue: boolean; dueToday: boolean;
  canComplete: boolean;
}
export interface MyFollowUps { today: string; due: FollowUp[]; upcoming: number }

/** What the viewer may see and do on a client page, decided by the server. */
export interface Access { edit: boolean; orders: boolean; parcels: boolean; billing: boolean; messages: boolean }
export interface Overview {
  can: Access;
  today: string;
  orders: { openOrders: number; piecesLeftToSend: number } | null;
  billing: { owed: number; overdue: number; avgDaysToPay: number | null; billsPaid: number } | null;
  followUps: { open: number; due: number };
}

export interface Share { text: string; contactName: string; phone: string; whatsappOptIn: boolean; waLink: string | null }

export const csv = (v: FormDataEntryValue | null) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const lines = (v: FormDataEntryValue | null) => String(v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
export const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "4 Nov" from "2026-11-04", with the year when it is not this year. */
export function fmtDay(day: string, today?: string) {
  const base = `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
  return today && today.slice(0, 4) !== day.slice(0, 4) ? `${base} ${day.slice(0, 4)}` : base;
}
export const fmtStamp = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
/** Rupees, with paise only when there are any. */
export const rupees = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function DuePill({ f, today }: { f: Pick<FollowUp, "overdue" | "dueToday" | "dueDate">; today?: string }) {
  if (f.dueToday) return <span className="pill pill-att">Due today</span>;
  return <span className={`pill ${f.overdue ? "pill-urg" : ""}`}>{f.overdue ? "Overdue · " : "Due "}{fmtDay(f.dueDate, today)}</span>;
}

export function ErrorBox({ text }: { text: string }) {
  return text ? <p role="alert" className="text-sm text-urgfg">{text}</p> : null;
}

export function Banner({ text }: { text: string }) {
  return text ? <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3.5 py-2.5 text-[13px] text-urgfg">{text}</div> : null;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1.5 min-w-0"><span className="lbl">{label}</span>{children}</label>;
}

/** One card on the client page: heading, optional count and actions. */
export function Section({ id, title, count, hint, actions, children }: {
  id: string; title: string; count?: number; hint?: ReactNode; actions?: ReactNode; children: ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className="card min-w-0">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-line">
        <h2 className="font-semibold text-[14px]">{title}</h2>
        {count !== undefined && count > 0 && <span className="pill !h-5 !text-[11px] tabular-nums">{count}</span>}
        {hint && <span className="text-[12px] text-mut">{hint}</span>}
        {actions && <div className="ml-auto flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** A quiet "nothing here yet" inside a card. */
export function Blank({ icon, title, text, action }: { icon: string; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-4 py-7 text-center flex flex-col items-center gap-1.5">
      <span className="chip !w-9 !h-9"><Icon name={icon} size={18} /></span>
      <div className="font-semibold text-[13.5px] mt-1">{title}</div>
      {text && <p className="text-[12.5px] text-mut max-w-sm">{text}</p>}
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div className={`m-4 rounded-lg bg-s2 animate-pulse ${className}`} />;
}

export function IconButton({ label, icon, onClick, danger, pressed }: {
  label: string; icon: string; onClick: () => void; danger?: boolean; pressed?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}
      className={`grid place-items-center w-7 h-7 rounded-md flex-none hover:bg-s2 ${pressed ? "text-pri" : "text-mut"} ${danger ? "hover:text-urgfg" : "hover:text-fg"}`}>
      <Icon name={icon} size={15} />
    </button>
  );
}

/**
 * A prepared message: preview, copy, open in WhatsApp. A person always taps Send,
 * and the WhatsApp link is offered only for a contact who has opted in.
 */
export function ShareBox({ share }: { share: Share }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share.text);
      setCopied(true);
      setFailed(false);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setFailed(true);
    }
  };
  const canSend = share.whatsappOptIn && !!share.waLink;
  return (
    <div className="flex flex-col gap-3">
      <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed rounded-lg border border-line bg-s2/60 px-3.5 py-3 max-h-[45vh] overflow-y-auto">{share.text}</pre>
      <p className="text-[12.5px] text-mut">
        {canSend
          ? <>Goes to <span className="text-fg font-medium">{share.contactName}</span> (+{share.phone}). You tap Send in WhatsApp.</>
          : share.phone
            ? <span className="text-attfg">{share.contactName} has not opted in to WhatsApp. Record the opt-in under Contacts, or copy the text.</span>
            : <>No contact with a phone number gets this. Add one under Contacts, or copy the text.</>}
      </p>
      <ErrorBox text={failed ? "Could not copy. Select the text and copy it by hand." : ""} />
      <div className="flex flex-wrap gap-2">
        {canSend && <a href={share.waLink!} target="_blank" rel="noopener noreferrer" className="btn btn-pri btn-sm"><Icon name="chat" size={15} />Open WhatsApp</a>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}><Icon name={copied ? "check" : "orders"} size={15} />{copied ? "Copied" : "Copy text"}</button>
      </div>
    </div>
  );
}

/** Profile fields shared by "Add client" and the profile editor. */
export function ClientFields({ c }: { c?: Client }) {
  return (
    <fieldset className="flex flex-col gap-4 min-w-0">
      <Field label="Name"><input name="name" required minLength={2} defaultValue={c?.name} autoFocus={!c} className="inp" placeholder="Orbit Toys" /></Field>
      <Field label="Legal name (printed on bills)"><input name="legalName" defaultValue={c?.legalName} className="inp" placeholder="Orbit Toys Pvt Ltd" /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="GSTIN"><input name="gstin" defaultValue={c?.gstin} maxLength={15} className="inp font-mono uppercase" placeholder="27ABCDE1234F1Z5" /></Field>
        <Field label="State"><input name="state" defaultValue={c?.state} className="inp" placeholder="Maharashtra" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Usual order type">
          <select name="defaultOrderType" defaultValue={c?.defaultOrderType ?? "small"} className="inp">
            <option value="small">Small</option><option value="bulk">Bulk</option>
          </select>
        </Field>
        <Field label="Payment terms (days)"><input name="paymentTermsDays" type="number" min={0} max={365} defaultValue={c?.paymentTermsDays ?? 15} className="inp" /></Field>
      </div>
      <Field label="Billing address"><textarea name="billingAddress" rows={2} defaultValue={c?.billingAddress} className="inp" /></Field>
      <Field label="Shipping addresses (one per line)"><textarea name="shippingAddresses" rows={2} defaultValue={c?.shippingAddresses.join("\n")} className="inp" /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Tags (comma separated)"><input name="tags" defaultValue={c?.tags.join(", ")} className="inp" placeholder="bulk buyer" /></Field>
        <Field label="How they found you"><input name="source" defaultValue={c?.source} className="inp" placeholder="Referral" /></Field>
      </div>
      <Field label="Profile remarks"><textarea name="notes" rows={2} defaultValue={c?.notes} className="inp" /></Field>
    </fieldset>
  );
}

export function clientBody(f: FormData) {
  return {
    name: str(f.get("name")),
    legalName: str(f.get("legalName")),
    gstin: str(f.get("gstin")).toUpperCase(),
    state: str(f.get("state")),
    defaultOrderType: str(f.get("defaultOrderType")),
    paymentTermsDays: Number(f.get("paymentTermsDays")) || 0,
    billingAddress: str(f.get("billingAddress")),
    shippingAddresses: lines(f.get("shippingAddresses")),
    tags: csv(f.get("tags")),
    source: str(f.get("source")),
    notes: str(f.get("notes")),
  };
}
