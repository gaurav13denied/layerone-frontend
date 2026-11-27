"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { EditItemsDialog } from "./edit-items";
import type { OrdersMeta } from "./new-order";
import { PoFileSection, type PoFile } from "./po-file";
import {
  ACTIVE, Banner, DELIVERY_STATUS, Dialog, DuePill, Field, MessageBox, ORDER_STATUS, STAGES,
  fmtDay, fmtStamp, itemLabel, type ItemLite, type Markers, type Share,
} from "./shared";

export interface OrderRow extends Markers {
  id: string; number: number; ref: string; reference: string; poNumber: string; clientId: string; client: string;
  type: "small" | "bulk"; status: string; source: string; orderDate: string; dueDate: string; note: string;
  cancelReason: string; shortCloseReason: string; lineCount: number; items: string[]; left: number; risk: "urgent" | "attention" | null;
  hasPoFile: boolean;
}
interface DLine extends Markers {
  id: string; itemId: string; item: string; variant: string; qty: number; packOf: number; note: string; left: number;
  stock: { locationId: string; location: string; qty: number }[];
  harvestRecords: number; minPieces: number; locked: boolean;
}
interface DHarvest {
  id: string; orderLineId: string; item: string; location: string; good: number; bad: number; badReason: string; harvestedBy: string; harvestedAt: string;
}
interface DParcel {
  id: string; shippedOn: string; location: string; courier: string; awb: string; trackingLink: string | null; deliveryStatus: string;
  deliveredOn: string | null; expectedBy: string; late: boolean; billed: boolean; lines: { orderLineId: string; item: string; qty: number }[];
}
interface Detail extends OrderRow { canRecord: boolean; poFile: PoFile | null; lines: DLine[]; harvests: DHarvest[]; parcels: DParcel[] }

type Sub = null | { kind: "harvest"; line: DLine } | { kind: "cancel" } | { kind: "short" } | { kind: "share" } | { kind: "edit" } | { kind: "items" };

/** "Record printed pieces": good pieces go into printed stock; bad pieces need a reason. */
function HarvestDialog({ line, meta, onClose, onSaved }: { line: DLine; meta: OrdersMeta; onClose: () => void; onSaved: () => void }) {
  const [good, setGood] = useState("");
  const [bad, setBad] = useState("");
  const [reason, setReason] = useState("");
  const [locationId, setLocationId] = useState(meta.locations[0]?.id ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const g = Number(good) || 0;
  const b = Number(bad) || 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (g + b < 1) return setError("Enter at least one good or bad piece.");
    if (b > 0 && !reason) return setError("Pick why the bad pieces failed.");
    setBusy(true);
    setError("");
    try {
      await api(`/order-lines/${line.id}/harvests`, {
        method: "POST",
        body: { good: g, bad: b, ...(b > 0 ? { badReason: reason } : {}), ...(meta.locations.length > 1 ? { locationId } : {}) },
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Record printed pieces" sub={`${itemLabel(line.item, line.variant)} · ${line.printed} of ${line.ordered} printed`} onClose={onClose} size="sm">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Good pieces" hint={line.left > 0 ? `${line.left} left to print` : "Fully printed"}>
            <input className="inp tabular-nums" type="number" min={0} step={1} inputMode="numeric" autoFocus value={good} onChange={(e) => setGood(e.target.value)} placeholder="0" />
          </Field>
          <Field label="Bad pieces" hint="Logged as waste">
            <input className="inp tabular-nums" type="number" min={0} step={1} inputMode="numeric" value={bad} onChange={(e) => setBad(e.target.value)} placeholder="0" />
          </Field>
        </div>
        {b > 0 && (
          <Field label="Why did they fail?">
            <select className="inp" value={reason} onChange={(e) => setReason(e.target.value)} required>
              <option value="" disabled>Pick a reason</option>
              {meta.badReasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
        )}
        {meta.locations.length > 1 && (
          <Field label="Goes into stock at">
            <select className="inp" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {meta.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        )}
        {g > line.left && line.left >= 0 && g > 0 && (
          <Banner tone="att" text={`That is ${g - line.left} more than the order needs. The extra pieces stay in printed stock.`} />
        )}
        <Banner text={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Record pieces"}</button>
      </form>
    </Dialog>
  );
}

function ReasonDialog({ kind, order, onClose, onDone }: { kind: "cancel" | "short"; order: Detail; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const cancel = kind === "cancel";
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/orders/${order.id}/${cancel ? "cancel" : "short-close"}`, { method: "POST", body: { reason: reason.trim() } });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={cancel ? `Cancel order ${order.ref}` : `Short-close order ${order.ref}`} onClose={onClose} size="sm">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-[13.5px] text-mut">
          {cancel
            ? "The order stays in the list for history; it is never deleted."
            : `The client accepted fewer pieces. ${order.sent} of ${order.ordered} were sent; the rest is released and stops counting as work to do.`}
        </p>
        <Field label="Reason">
          <textarea className="inp" rows={3} required minLength={2} maxLength={300} autoFocus value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder={cancel ? "e.g. Client withdrew the PO" : "e.g. Client accepted 24 instead of 30"} />
        </Field>
        <Banner text={error} />
        <button className={`btn ${cancel ? "!bg-urg !text-white" : "btn-pri"}`} disabled={busy || reason.trim().length < 2}>
          {busy ? "Saving…" : cancel ? "Cancel this order" : "Short-close this order"}
        </button>
      </form>
    </Dialog>
  );
}

function ShareDialog({ order, onClose }: { order: Detail; onClose: () => void }) {
  const [share, setShare] = useState<Share | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Share>(`/orders/${order.id}/share`).then(setShare).catch((e) => setError(e.message));
  }, [order.id]);
  return (
    <Dialog title="Share status" sub="Progress per item, without prices. You tap Send in WhatsApp." onClose={onClose} size="sm">
      {share ? <MessageBox share={share} /> : error ? <Banner text={error} /> : <div className="h-32 rounded-lg bg-s2 animate-pulse" />}
    </Dialog>
  );
}

function EditDialog({ order, onClose, onSaved }: { order: Detail; onClose: () => void; onSaved: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      await api(`/orders/${order.id}`, { method: "PATCH", body: { ref: s("ref"), poNumber: s("poNumber"), dueDate: s("dueDate"), type: s("type"), note: s("note") } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Edit order ${order.ref}`} onClose={onClose} size="sm">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Reference"><input name="ref" className="inp" maxLength={80} defaultValue={order.reference} /></Field>
          <Field label="PO number"><input name="poNumber" className="inp" maxLength={80} defaultValue={order.poNumber} /></Field>
          <Field label="Due date"><input name="dueDate" type="date" className="inp" required min={order.orderDate} defaultValue={order.dueDate} /></Field>
          <Field label="Order type">
            <select name="type" className="inp" defaultValue={order.type}><option value="small">Small</option><option value="bulk">Bulk</option></select>
          </Field>
        </div>
        <Field label="Note"><textarea name="note" className="inp" rows={3} maxLength={1000} defaultValue={order.note} /></Field>
        <Banner text={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </form>
    </Dialog>
  );
}

/** One order: lines with the six numbers per item, printed pieces, parcels and the manual actions. */
export function OrderDrawer({ id, meta, items, canEdit, canHarvest, notice: opening = "", onClose, onChanged }: {
  id: string; meta: OrdersMeta; items: ItemLite[]; canEdit: boolean; canHarvest: boolean;
  /** Something the person must know on opening, e.g. the PO file did not upload. */
  notice?: string; onClose: () => void; onChanged: () => void;
}) {
  const [order, setOrder] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(opening);
  const [sub, setSub] = useState<Sub>(null);

  const load = useCallback(() => {
    api<Detail>(`/orders/${id}`).then(setOrder).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const changed = () => { setSub(null); load(); onChanged(); };
  const run = async (p: Promise<unknown>) => {
    setError("");
    try { await p; changed(); } catch (e) { setError((e as Error).message); }
  };

  const status = order ? ORDER_STATUS[order.status] ?? ORDER_STATUS.open : null;
  const active = !!order && ACTIVE.includes(order.status);
  const record = canHarvest && !!order?.canRecord;
  const multi = meta.locations.length > 1;

  return (
    <>
      <Dialog
        drawer size="lg" onClose={onClose}
        title={order ? <span className="flex flex-wrap items-center gap-2">Order {order.ref}{status && <span className={`pill ${status.pill}`}>{status.label}</span>}</span> : "Order"}
        sub={order && <>{order.client} · <span className="capitalize">{order.type}</span> · ordered {fmtDay(order.orderDate, meta.today)}{order.poNumber && <> · PO {order.poNumber}</>}</>}
        footer={order && (
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => setSub({ kind: "share" })}><Icon name="chat" size={15} />Share status</button>
            {canEdit && active && <button className="btn btn-ghost btn-sm" onClick={() => setSub({ kind: "edit" })}>Edit details</button>}
            {canEdit && active && (
              <span className="ml-auto flex gap-2">
                {(order.sent > 0 || order.printed > 0) && <button className="btn btn-ghost btn-sm" onClick={() => setSub({ kind: "short" })}>Short-close</button>}
                {order.sent === 0 && <button className="btn btn-ghost btn-sm !text-urgfg" onClick={() => setSub({ kind: "cancel" })}>Cancel order</button>}
              </span>
            )}
            {canEdit && (order.status === "cancelled" || order.status === "short_closed") && (
              <button className="btn btn-ghost btn-sm ml-auto" onClick={() => run(api(`/orders/${order.id}/reopen`, { method: "POST" }))}>Reopen order</button>
            )}
          </>
        )}
      >
        {!order ? (
          error ? <Banner text={error} /> : <div className="flex flex-col gap-3"><div className="h-20 rounded-lg bg-s2 animate-pulse" /><div className="h-48 rounded-lg bg-s2 animate-pulse" /></div>
        ) : (
          <div className="flex flex-col gap-6">
            <Banner text={error} />
            {order.status === "cancelled" && <Banner text={`Cancelled: ${order.cancelReason}`} />}
            {order.status === "short_closed" && <Banner tone="att" text={`Short-closed: ${order.shortCloseReason}`} />}
            <Banner tone="att" text={notice} />

            {/* where the order stands */}
            <section className="rounded-lg border border-line p-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-3.5">
                <div className="text-[13px] text-mut">Due <span className="text-fg font-medium">{fmtDay(order.dueDate, meta.today)}</span></div>
                <DuePill due={order.dueDate} today={meta.today} status={order.status} risk={order.risk} />
                <div className="text-[13px] text-mut ml-auto tabular-nums">{order.ordered.toLocaleString("en-IN")} pieces ordered{active && order.left > 0 && <> · <span className="text-fg font-medium">{order.left}</span> left to print</>}</div>
              </div>
              <div className="grid grid-cols-5 gap-3">
                {STAGES.map((s) => {
                  const v = order[s.key];
                  const pct = order.ordered ? Math.min(100, Math.round((v / order.ordered) * 100)) : 0;
                  return (
                    <div key={s.key} className="min-w-0">
                      <div className="lbl !text-[10.5px] truncate">{s.label}</div>
                      <div className="text-[17px] font-semibold tabular-nums mt-1 leading-none">{v}<span className="text-[12px] font-normal text-dim"> / {order.ordered}</span></div>
                      <div className="h-1.5 rounded-full bg-s3 overflow-hidden mt-2">
                        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: pct >= 100 ? "var(--ok)" : "var(--pri)" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {order.note && <p className="text-[13px] text-mut mt-3.5 pt-3 border-t border-line whitespace-pre-wrap">{order.note}</p>}
            </section>

            {/* lines */}
            <section>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h3 className="font-semibold text-[14px] flex-1">Items</h3>
                {canEdit && active && (
                  <button className="btn btn-ghost btn-sm" onClick={() => { setNotice(""); setSub({ kind: "items" }); }}>Edit items</button>
                )}
                {canEdit && !active && (
                  <span className="text-[12.5px] text-mut">
                    {order.status === "cancelled" || order.status === "short_closed" ? "Reopen the order to edit its items."
                      : order.status === "closed" ? "Closed: everything is delivered, so items are fixed." : ""}
                  </span>
                )}
              </div>
              <div className="rounded-lg border border-line overflow-x-auto">
                <table className="tbl min-w-[700px]">
                  <thead>
                    <tr><th>Item</th><th className="!text-right">Ordered</th><th className="!text-right">Printed</th><th className="!text-right">Sent</th><th className="!text-right">Delivered</th><th className="!text-right">Billed</th><th className="!text-right">Paid</th>{record && <th />}</tr>
                  </thead>
                  <tbody>
                    {order.lines.map((l) => {
                      const cell = (v: number) => <td className={`text-right tabular-nums ${v >= l.ordered ? "text-okfg font-medium" : v === 0 ? "text-dim" : ""}`}>{v}</td>;
                      return (
                        <tr key={l.id}>
                          <td>
                            <div className="font-medium">{l.item}{l.variant && <span className="pill pill-pri !h-5 !text-[11px] ml-2">{l.variant}</span>}</div>
                            <div className="text-[12px] text-mut">
                              {l.packOf > 1 && <>{l.qty} × pack of {l.packOf} · </>}
                              {l.stock.length ? l.stock.map((s) => `${s.qty} ready to ship${multi ? ` at ${s.location}` : ""}`).join(" · ") : l.left > 0 ? `${l.left} left to print` : "Nothing waiting to ship"}
                              {l.note && <> · {l.note}</>}
                            </div>
                          </td>
                          <td className="text-right tabular-nums font-medium">{l.ordered}</td>
                          {cell(l.printed)}{cell(l.sent)}{cell(l.delivered)}{cell(l.billed)}{cell(l.paid)}
                          {record && (
                            <td className="text-right">
                              <button className="btn btn-ghost btn-sm" onClick={() => setSub({ kind: "harvest", line: l })}><Icon name="plus" size={14} />Record printed</button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[12px] text-mut mt-2">Billed and Paid fill in once the parcel has its bill. All numbers are worked out from harvests, parcels and bills.</p>
            </section>

            <PoFileSection orderId={order.id} file={order.poFile} canEdit={canEdit} onChanged={() => { setNotice(""); changed(); }} />

            {/* printed pieces */}
            <section>
              <h3 className="font-semibold text-[14px] mb-2">Printed pieces <span className="text-mut font-normal">· {order.harvests.length}</span></h3>
              {order.harvests.length === 0 ? (
                <p className="text-[13px] text-mut rounded-lg border border-dashed border-line px-4 py-5 text-center">
                  Nothing recorded yet.{record && " Use Record printed on a line when pieces come off the plate."}
                </p>
              ) : (
                <ul className="rounded-lg border border-line divide-y divide-line">
                  {order.harvests.map((h) => (
                    <li key={h.id} className="flex items-center gap-3 px-3.5 py-2.5">
                      <span className="chip !w-7 !h-7 !bg-ok/12 !text-okfg"><Icon name="check" size={15} /></span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px]"><span className="font-medium tabular-nums">{h.good} good</span>{h.bad > 0 && <span className="text-urgfg tabular-nums"> · {h.bad} bad ({h.badReason})</span>} · {h.item}</div>
                        <div className="text-[12px] text-mut">{fmtStamp(h.harvestedAt)}{h.harvestedBy && ` · ${h.harvestedBy}`}{multi && ` · ${h.location}`}</div>
                      </div>
                      {record && (
                        <button className="btn btn-ghost btn-sm" title="Remove this record"
                          onClick={() => { if (confirm(`Remove this record of ${h.good} good pieces?`)) run(api(`/harvests/${h.id}`, { method: "DELETE" })); }}>
                          Undo
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* parcels */}
            <section>
              <div className="flex items-center gap-2 mb-2">
                <h3 className="font-semibold text-[14px] flex-1">Parcels <span className="text-mut font-normal">· {order.parcels.length}</span></h3>
                <Link href="/app/delivery" className="text-[12.5px] font-medium text-pri hover:underline inline-flex items-center gap-1">Stock &amp; delivery<Icon name="chev" size={13} /></Link>
              </div>
              {order.parcels.length === 0 ? (
                <p className="text-[13px] text-mut rounded-lg border border-dashed border-line px-4 py-5 text-center">No parcel yet. Printed pieces are shipped from Stock &amp; delivery.</p>
              ) : (
                <ul className="rounded-lg border border-line divide-y divide-line">
                  {order.parcels.map((p) => {
                    const st = DELIVERY_STATUS[p.deliveryStatus] ?? DELIVERY_STATUS.booked;
                    return (
                      <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5">
                        <span className="chip !w-7 !h-7"><Icon name="truck" size={15} /></span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px]">{p.lines.map((l) => `${l.item} – ${l.qty}`).join(", ")}</div>
                          <div className="text-[12px] text-mut">
                            Shipped {fmtDay(p.shippedOn, meta.today)}{multi && ` from ${p.location}`} · {p.courier === "local" ? "Local delivery" : p.trackingLink ? <a className="text-pri hover:underline font-mono" href={p.trackingLink} target="_blank" rel="noopener noreferrer">{p.awb}</a> : "Courier"}
                            {p.deliveredOn ? ` · delivered ${fmtDay(p.deliveredOn, meta.today)}` : ` · expected ${fmtDay(p.expectedBy, meta.today)}`}
                          </div>
                        </div>
                        {p.late && p.deliveryStatus !== "delivered" && <span className="pill pill-urg">Late</span>}
                        {p.billed && <span className="pill pill-ok">Billed</span>}
                        <span className={`pill ${st.pill}`}>{st.label}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </Dialog>

      {order && sub?.kind === "harvest" && <HarvestDialog line={sub.line} meta={meta} onClose={() => setSub(null)} onSaved={changed} />}
      {order && (sub?.kind === "cancel" || sub?.kind === "short") && <ReasonDialog kind={sub.kind} order={order} onClose={() => setSub(null)} onDone={changed} />}
      {order && sub?.kind === "share" && <ShareDialog order={order} onClose={() => setSub(null)} />}
      {order && sub?.kind === "edit" && <EditDialog order={order} onClose={() => setSub(null)} onSaved={changed} />}
      {order && sub?.kind === "items" && (
        <EditItemsDialog order={order} items={items} onClose={() => setSub(null)} onSaved={(n) => { setNotice(n); changed(); }} />
      )}
    </>
  );
}
