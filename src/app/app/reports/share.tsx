"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { openPrintable } from "../billing/shared";
import { ErrorBanner, longDay, money, monthName } from "./ui";

/* "Share with a client": pick a client and a document, look at exactly what
 * the client will get, then print it (Print / Save as PDF) or copy the
 * prepared WhatsApp text. The documents come from /reports/share/*, which
 * never carry prices lists, costs, notes, printers, locations or other clients.
 * Bills and statements stay in Billing: this screen only links to them. */

interface Options {
  clients: { id: string; name: string }[];
  documents: { order: boolean; items: boolean; monthly: boolean; statement: boolean; bills: boolean };
  thisMonth: string;
}
interface ClientOptions {
  client: { id: string; name: string };
  contactName: string;
  whatsappOptIn: boolean;
  orders: { id: string; ref: string; orderDate: string; dueDate: string; status: string }[];
  months: string[];
}
interface Message { text: string; contactName: string; whatsappOptIn: boolean; waLink: string | null }
interface ItemRow { item: string; variant: string; ordered: number; ready: number; sent: number; delivered: number; status: string; orders?: string[] }
interface OrderDoc {
  document: "order"; title: string; client: string; ref: string; poNumber: string; orderDate: string; dueDate: string; status: string;
  items: ItemRow[]; totals: { ordered: number; ready: number; sent: number; delivered: number }; share: Message;
}
interface ItemsDoc { document: "items"; title: string; client: string; scope: "open" | "all"; items: ItemRow[]; share: Message }
interface MonthlyDoc {
  document: "monthly"; title: string; client: string; month: string; monthLabel: string; from: string; to: string;
  ordersPlaced: number; piecesOrdered: number; piecesDelivered: number;
  orders: { ref: string; orderDate: string; dueDate: string; pieces: number; status: string }[];
  delivered: { item: string; variant: string; pieces: number }[];
  bills: { number: string; date: string; dueOn: string; total: number; status: string }[] | null; billed: number;
  payments: { date: string; mode: string; amount: number }[] | null; paid: number;
  share: Message;
}
type Doc = OrderDoc | ItemsDoc | MonthlyDoc;
type Kind = "order" | "items" | "monthly" | "statement";

const KINDS: { key: Kind; label: string; sub: string; icon: string }[] = [
  { key: "order", label: "Order status", sub: "One order, item by item. No prices.", icon: "orders" },
  { key: "items", label: "Item status", sub: "Every item across the client's orders.", icon: "layers" },
  { key: "monthly", label: "Monthly summary", sub: "Orders placed, pieces delivered, bills and payments.", icon: "cal" },
  { key: "statement", label: "Statement and bills", sub: "Made in Billing: opens from there.", icon: "bill" },
];
const STATUS_PILL: Record<string, string> = {
  Delivered: "pill-ok", Sent: "pill-pri", Printed: "pill-info", Printing: "pill-att", "Part sent": "pill-att", "In production": "pill-pri", Confirmed: "pill-info", Paid: "pill-ok", "Part paid": "pill-att", Unpaid: "",
};
const Pill = ({ s }: { s: string }) => <span className={`pill ${STATUS_PILL[s] ?? ""}`}>{s}</span>;
const itemName = (i: { item: string; variant: string }) => (i.variant ? `${i.item} (${i.variant})` : i.item);

function Tiles({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-lg border border-line px-3 py-2">
          <div className="text-[12px] text-mut">{label}</div>
          <div className="text-lg font-semibold tabular-nums leading-tight">{value}</div>
        </div>
      ))}
    </div>
  );
}
function ItemsTable({ items, withOrders }: { items: ItemRow[]; withOrders?: boolean }) {
  if (!items.length) return <p className="text-[13px] text-mut py-4">No items to show.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="tbl">
        <thead><tr><th>Item</th>{withOrders && <th>Orders</th>}<th className="!text-right">Ordered</th><th className="!text-right">Ready</th><th className="!text-right">Sent</th><th className="!text-right">Delivered</th><th>Status</th></tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={`${i.item}|${i.variant}`}>
              <td className="font-medium">{itemName(i)}</td>
              {withOrders && <td className="text-mut">{(i.orders ?? []).join(", ")}</td>}
              <td className="text-right tabular-nums">{i.ordered}</td><td className="text-right tabular-nums">{i.ready}</td>
              <td className="text-right tabular-nums">{i.sent}</td><td className="text-right tabular-nums">{i.delivered}</td>
              <td><Pill s={i.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const H = ({ children }: { children: ReactNode }) => <h3 className="lbl mt-1">{children}</h3>;

function Preview({ doc }: { doc: Doc }) {
  if (doc.document === "order") {
    return (
      <>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mut">
          <span>Order <b className="text-fg">{doc.ref}</b></span><span>Placed {longDay(doc.orderDate)}</span><span>Due <b className="text-fg">{longDay(doc.dueDate)}</b></span>
          {doc.poNumber && <span>PO {doc.poNumber}</span>}<Pill s={doc.status} />
        </div>
        <Tiles items={[["Ordered", doc.totals.ordered], ["Ready to ship", doc.totals.ready], ["Sent", doc.totals.sent], ["Delivered", doc.totals.delivered]]} />
        <ItemsTable items={doc.items} />
      </>
    );
  }
  if (doc.document === "items") {
    const total = (k: "ordered" | "ready" | "sent" | "delivered") => doc.items.reduce((s, i) => s + i[k], 0);
    return (
      <>
        <Tiles items={[["Ordered", total("ordered")], ["Ready to ship", total("ready")], ["Sent", total("sent")], ["Delivered", total("delivered")]]} />
        {doc.items.length ? <ItemsTable items={doc.items} withOrders /> : <p className="text-[13px] text-mut py-4">{doc.scope === "open" ? "This client has no open orders right now. Switch to all orders to see the history." : "This client has no orders yet."}</p>}
      </>
    );
  }
  return (
    <>
      <Tiles items={[
        ["Orders placed", doc.ordersPlaced], ["Pieces ordered", doc.piecesOrdered], ["Pieces delivered", doc.piecesDelivered],
        ...(doc.bills ? ([["Billed · paid", <span key="m" className="text-[15px]">{money(doc.billed)} · {money(doc.paid)}</span>]] as [string, ReactNode][]) : []),
      ]} />
      <H>Orders placed</H>
      {doc.orders.length ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="tbl">
            <thead><tr><th>Order</th><th>Placed</th><th>Due</th><th className="!text-right">Pieces</th><th>Status</th></tr></thead>
            <tbody>{doc.orders.map((o) => <tr key={o.ref}><td className="font-medium">{o.ref}</td><td>{longDay(o.orderDate)}</td><td>{longDay(o.dueDate)}</td><td className="text-right tabular-nums">{o.pieces}</td><td><Pill s={o.status} /></td></tr>)}</tbody>
          </table>
        </div>
      ) : <p className="text-[13px] text-mut">No orders were placed in {doc.monthLabel}.</p>}
      <H>Delivered</H>
      {doc.delivered.length ? (
        <ul className="rounded-lg border border-line divide-y divide-line text-[13.5px]">
          {doc.delivered.map((d) => <li key={itemName(d)} className="flex px-3.5 py-2"><span className="flex-1">{itemName(d)}</span><span className="tabular-nums font-medium">{d.pieces}</span></li>)}
        </ul>
      ) : <p className="text-[13px] text-mut">Nothing was delivered in {doc.monthLabel}.</p>}
      {doc.bills && (
        <>
          <H>Bills raised</H>
          {doc.bills.length ? (
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="tbl">
                <thead><tr><th>Bill</th><th>Date</th><th>Due</th><th className="!text-right">Total</th><th>Status</th></tr></thead>
                <tbody>{doc.bills.map((b) => <tr key={b.number}><td className="font-medium">{b.number}</td><td>{longDay(b.date)}</td><td>{longDay(b.dueOn)}</td><td className="text-right tabular-nums">{money(b.total)}</td><td><Pill s={b.status} /></td></tr>)}</tbody>
              </table>
            </div>
          ) : <p className="text-[13px] text-mut">No bills were raised in {doc.monthLabel}.</p>}
          <H>Payments received</H>
          {doc.payments?.length ? (
            <ul className="rounded-lg border border-line divide-y divide-line text-[13.5px]">
              {doc.payments.map((p, i) => <li key={i} className="flex gap-3 px-3.5 py-2"><span>{longDay(p.date)}</span><span className="flex-1 text-mut">{p.mode}</span><span className="tabular-nums font-medium">{money(p.amount)}</span></li>)}
            </ul>
          ) : <p className="text-[13px] text-mut">No payments were received in {doc.monthLabel}.</p>}
        </>
      )}
    </>
  );
}

export function ShareSection() {
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState("");
  const [clientId, setClientId] = useState("");
  const [client, setClient] = useState<ClientOptions | null>(null);
  const [kind, setKind] = useState<Kind>("order");
  const [orderId, setOrderId] = useState("");
  const [scope, setScope] = useState<"open" | "all">("open");
  const [month, setMonth] = useState("");
  const [result, setResult] = useState<{ path: string; doc: Doc } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api<Options>("/reports/share").then(setOptions).catch((e) => setError(e.message));
  }, []);

  const ordersOn = !!options?.documents.order;
  useEffect(() => {
    if (!clientId || !ordersOn) return;
    let live = true;
    api<ClientOptions>(`/reports/share/clients/${clientId}`)
      .then((c) => {
        if (!live) return;
        setClient(c);
        setOrderId(c.orders[0]?.id ?? "");
        setMonth(c.months[0] ?? "");
      })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [clientId, ordersOn]);

  const ready = client?.client.id === clientId;
  /** The document's API path; "" while something still has to be picked. */
  const path = !clientId || !ready || kind === "statement" ? ""
    : kind === "order" ? (orderId ? `/reports/share/orders/${orderId}` : "")
    : kind === "items" ? `/reports/share/clients/${clientId}/items?scope=${scope}`
    : month ? `/reports/share/clients/${clientId}/monthly?month=${month}` : "";

  useEffect(() => {
    if (!path) return;
    let live = true;
    api<Doc>(path).then((doc) => { if (live) { setResult({ path, doc }); setError(""); } }).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [path]);

  const doc = path && result?.path === path ? result.doc : null;
  const printPath = path.includes("?") ? path.replace("?", "/print?") : `${path}/print`;
  const print = (p: string) => openPrintable(p).catch((e) => setError(e.message));
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy. Select the text and copy it by hand.");
    }
  };
  const pickClient = (id: string) => { setClientId(id); setError(""); setCopied(false); };
  const available = (k: Kind) => (k === "statement" ? !!options?.documents.statement : !!options?.documents[k]);

  if (!options) return error ? <ErrorBanner>{error}</ErrorBanner> : <div className="card h-[260px] bg-s2 animate-pulse" aria-busy="true" />;

  if (!options.clients.length) {
    return (
      <div className="card px-6 py-12 text-center">
        <span className="grid place-items-center w-11 h-11 rounded-xl bg-pri/10 text-pri mx-auto mb-3"><Icon name="users" size={20} /></span>
        <h2 className="font-semibold">No clients to share with yet</h2>
        <p className="text-[13.5px] text-mut mt-1 max-w-md mx-auto">Once a client has orders you can send them an order status, an item status or a monthly summary from here, as a PDF or a WhatsApp message.</p>
        <Link href="/app/crm" className="btn btn-pri mt-4"><Icon name="plus" size={16} />Add a client</Link>
      </div>
    );
  }

  return (
    <div className="grid xl:grid-cols-[340px_1fr] gap-4 items-start">
      <div className="card p-5 flex flex-col gap-4">
        <div>
          <label className="lbl block mb-1.5" htmlFor="share-client">Client</label>
          <select id="share-client" className="inp" value={clientId} onChange={(e) => pickClient(e.target.value)}>
            <option value="">Pick a client…</option>
            {options.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <div className="lbl mb-1.5">Document</div>
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Document">
            {KINDS.map((d) => {
              const on = available(d.key);
              return (
                <button key={d.key} type="button" role="radio" aria-checked={kind === d.key} disabled={!on} onClick={() => setKind(d.key)}
                  className={`text-left rounded-lg border px-3 py-2.5 flex items-start gap-3 transition-colors disabled:opacity-55 ${kind === d.key ? "border-pri bg-pri/[0.06]" : "border-line hover:bg-s2"}`}>
                  <span className={`grid place-items-center w-8 h-8 rounded-lg flex-none ${kind === d.key ? "bg-pri text-priink" : "bg-s2 text-mut"}`}><Icon name={d.icon} size={16} /></span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium">{d.label}</span>
                    <span className="block text-[12px] text-mut">{on ? d.sub : "Not on your plan"}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        {ready && kind === "order" && (
          <div>
            <label className="lbl block mb-1.5" htmlFor="share-order">Order</label>
            {client.orders.length ? (
              <select id="share-order" className="inp" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                {client.orders.map((o) => <option key={o.id} value={o.id}>{o.ref} · due {longDay(o.dueDate)} · {o.status}</option>)}
              </select>
            ) : <p className="text-[13px] text-mut">This client has no orders yet. <Link href="/app/orders" className="text-pri font-medium hover:underline">Add an order</Link></p>}
          </div>
        )}
        {ready && kind === "items" && (
          <div>
            <div className="lbl mb-1.5">Which orders</div>
            <div className="inline-flex rounded-lg border border-line p-0.5 bg-s2">
              {(["open", "all"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={scope === s} onClick={() => setScope(s)}
                  className={`px-3 h-7 rounded-md text-[13px] font-medium ${scope === s ? "bg-s1 shadow-[var(--shadow)]" : "text-mut"}`}>{s === "open" ? "Open orders" : "All orders"}</button>
              ))}
            </div>
          </div>
        )}
        {ready && kind === "monthly" && (
          <div>
            <label className="lbl block mb-1.5" htmlFor="share-month">Month</label>
            <input id="share-month" type="month" className="inp" value={month} max={options.thisMonth} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            {client.months.length > 1 && <p className="text-[12px] text-mut mt-1.5">Months with orders: {client.months.slice(0, 6).map(monthName).join(", ")}</p>}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4 min-w-0">
        {error && <ErrorBanner>{error}</ErrorBanner>}
        {!clientId ? (
          <div className="card px-6 py-14 text-center">
            <span className="grid place-items-center w-11 h-11 rounded-xl bg-pri/10 text-pri mx-auto mb-3"><Icon name="chat" size={20} /></span>
            <h2 className="font-semibold">Pick a client to prepare a document</h2>
            <p className="text-[13.5px] text-mut mt-1 max-w-md mx-auto">You will see exactly what the client gets before anything is sent. Costs, internal notes, printers, locations and other clients are never included.</p>
          </div>
        ) : kind === "statement" ? (
          <div className="card p-6 flex flex-col gap-3">
            <h2 className="font-semibold">Statement and bills</h2>
            <p className="text-[13.5px] text-mut max-w-xl">Bill PDFs and the statement are made in Billing, so they always match what was billed and paid. Open the statement for this financial year here, or go to Billing for another range or a single bill.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-pri" onClick={() => print(`/clients/${clientId}/statement/print`)}><Icon name="bill" size={16} />Print / Save statement as PDF</button>
              <Link href="/app/billing" className="btn btn-ghost">Open Billing<Icon name="chev" size={14} /></Link>
            </div>
          </div>
        ) : !doc ? (
          path ? <div className="card h-[320px] bg-s2 animate-pulse" aria-busy="true" /> : (
            <div className="card px-6 py-12 text-center text-[13.5px] text-mut">{ready ? "Nothing to preview yet for this choice." : ordersOn ? "Loading the client…" : "Order documents need Orders, which is not on your plan."}</div>
          )
        ) : (
          <>
            <section className="card p-5 flex flex-col gap-3.5" aria-label="Preview">
              <div className="flex flex-wrap items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="lbl">Preview · what the client sees</div>
                  <h2 className="text-[17px] font-semibold tracking-tight mt-0.5">{doc.title}</h2>
                  <div className="text-[13px] text-mut">For {doc.client}</div>
                </div>
                <button className="btn btn-pri btn-sm" onClick={() => print(printPath)}><Icon name="bill" size={15} />Print / Save as PDF</button>
              </div>
              <Preview doc={doc} />
            </section>
            <section className="card p-5 flex flex-col gap-3" aria-label="WhatsApp message">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-semibold flex-1">Message to send</h2>
                {doc.share.whatsappOptIn
                  ? <span className="pill pill-ok">{doc.share.contactName} · WhatsApp opt-in</span>
                  : <span className="pill pill-att">No WhatsApp opt-in</span>}
              </div>
              <textarea className="inp font-mono !text-[12.5px] leading-relaxed" readOnly rows={Math.min(12, doc.share.text.split("\n").length + 1)} value={doc.share.text} aria-label="Prepared message" />
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn btn-sm" onClick={() => copy(doc.share.text)}><Icon name={copied ? "check" : "orders"} size={15} />{copied ? "Copied" : "Copy text"}</button>
                {doc.share.waLink && <a className="btn btn-sm btn-pri" href={doc.share.waLink} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={15} />Open WhatsApp</a>}
                {!doc.share.waLink && (
                  <span className="text-[12.5px] text-mut">
                    {doc.share.contactName ? `${doc.share.contactName} has not opted in to WhatsApp.` : "This client has no contact who receives updates."} Record it under <Link href="/app/crm" className="text-pri font-medium hover:underline">Clients &amp; CRM</Link>, or copy the text.
                  </span>
                )}
              </div>
              <p className="text-[12px] text-dim">Nothing is sent from here: WhatsApp opens with the text filled in and you tap Send.</p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
