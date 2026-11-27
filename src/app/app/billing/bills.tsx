"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Dialog, Empty, MessageBox, fmtDay, fmtStamp, itemLabel } from "../orders/shared";
import { BILL_STATUS, MODE, PaidPill, Tabs, openPrintable, owes, rs, type BillDetail, type BillRow, type ClientOpt } from "./shared";

const FILTERS = [
  ["all", "All"], ["draft", "Draft"], ["ready", "Ready to send"], ["sent", "Sent"],
  ["open", "Unpaid"], ["overdue", "Overdue"], ["paid", "Paid"], ["cancelled", "Cancelled"],
] as const;
type Filter = (typeof FILTERS)[number][0];

const matches = (b: BillRow, f: Filter) =>
  f === "all" ? true
  : f === "open" ? owes(b) && b.balance > 0
  : f === "overdue" ? b.overdue
  : f === "paid" ? owes(b) && b.paidStatus === "paid"
  : b.status === f;

/** Bills: every bill with its status, paid marker and due date. */
export function BillsTab({ bills, clients, today, canEdit, onChanged }: {
  bills: BillRow[]; clients: ClientOpt[]; today: string; canEdit: boolean; onChanged: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [clientId, setClientId] = useState("");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const needle = q.trim().toLowerCase();
  const inClient = bills.filter((b) => !clientId || b.clientId === clientId);
  const shown = inClient.filter((b) =>
    matches(b, filter) &&
    (!needle || [b.number, b.client, ...b.orderRefs, ...b.lines.map((l) => itemLabel(l.item, l.variant))].some((v) => v.toLowerCase().includes(needle))));
  const withBills = clients.filter((c) => bills.some((b) => b.clientId === c.id));

  if (bills.length === 0) {
    return (
      <Empty
        icon="bill" title="No bills yet"
        text="A bill is made by the app the moment a parcel is delivered: quantities from the parcel, rates from your price list. Nothing to type."
        action={<Link href="/app/delivery" className="btn btn-ghost"><Icon name="truck" size={16} />Go to Stock &amp; delivery</Link>}
      />
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs tabs={FILTERS.map(([f, label]) => [f, label, inClient.filter((b) => matches(b, f)).length] as const)} value={filter} onChange={setFilter} />
        <select className="inp sm:!w-52 sm:ml-auto" aria-label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="">All clients</option>
          {withBills.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="search" className="inp sm:!w-60" placeholder="Search number, client, order or item" aria-label="Search bills" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card overflow-x-auto">
        <table className="tbl min-w-[920px]">
          <thead>
            <tr><th>Bill no.</th><th>Client</th><th>Date</th><th>Items</th><th className="!text-right">Total</th><th>Status</th><th>Paid</th><th>Due</th></tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={8} className="text-mut text-center !py-8">No bills match.</td></tr>}
            {shown.map((b) => {
              const st = BILL_STATUS[b.status];
              return (
                <tr key={b.id} className="cursor-pointer" onClick={() => setOpenId(b.id)}>
                  <td className="whitespace-nowrap">
                    <button className={`font-mono text-[13px] font-medium hover:text-pri ${b.status === "cancelled" ? "line-through text-mut" : ""}`} onClick={(e) => { e.stopPropagation(); setOpenId(b.id); }}>{b.number}</button>
                  </td>
                  <td className="max-w-[200px]"><div className="font-semibold truncate">{b.client}</div></td>
                  <td className="tabular-nums whitespace-nowrap">{fmtDay(b.date, today)}</td>
                  <td className="max-w-[240px]">
                    <div className="truncate">{b.lines.slice(0, 2).map((l) => `${itemLabel(l.item, l.variant)} – ${l.qty}`).join(", ")}{b.lines.length > 2 && ` +${b.lines.length - 2}`}</div>
                    <div className="text-[12px] text-mut truncate">{b.pieces} pcs{b.orderRefs.length > 0 ? ` · order ${b.orderRefs.join(", ")}` : " · extra pieces"}</div>
                  </td>
                  <td className="text-right tabular-nums font-medium whitespace-nowrap">
                    {b.priceMissing > 0 ? <span className="text-mut">–</span> : rs(b.total)}
                    {owes(b) && b.paidStatus === "part_paid" && <div className="text-[12px] text-attfg font-normal">{rs(b.balance)} short</div>}
                  </td>
                  <td>
                    <span className={`pill ${st.pill}`}>{st.label}</span>
                    {b.priceMissing > 0 && <span className="pill pill-urg ml-1">Price missing</span>}
                  </td>
                  <td><PaidPill bill={b} /></td>
                  <td className="tabular-nums whitespace-nowrap">
                    {!owes(b) ? <span className="text-dim">–</span>
                      : b.paidStatus === "paid" ? <span className="text-mut">Paid {fmtDay(b.paidOn, today)}</span>
                      : <span className={b.overdue ? "text-urgfg font-medium" : ""}>{fmtDay(b.dueOn, today)}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {openId && <BillDialog id={openId} today={today} canEdit={canEdit} onClose={() => setOpenId(null)} onChanged={onChanged} onOpen={setOpenId} />}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="lbl !text-[10.5px]">{label}</div>
      <div className="text-[13.5px] mt-1 break-words">{children}</div>
    </div>
  );
}

/** One bill: lines, missing prices, the extra charge, payments, the prepared messages and print. */
export function BillDialog({ id, today, canEdit, onClose, onChanged, onOpen }: {
  id: string; today: string; canEdit: boolean; onClose: () => void; onChanged: () => void; onOpen: (id: string) => void;
}) {
  const [bill, setBill] = useState<BillDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [editExtra, setEditExtra] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(() => {
    api<BillDetail>(`/bills/${id}`).then(setBill).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function run(p: Promise<BillDetail>) {
    setBusy(true);
    setError("");
    try {
      const next = await p;
      onChanged();
      if (next.id === id) setBill(next);
      return next;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function savePrices(e: FormEvent) {
    e.preventDefault();
    const prices = Object.entries(rates).filter(([, v]) => v.trim() !== "").map(([lineId, v]) => ({ lineId, rate: Number(v) }));
    if (!prices.length) return;
    if (prices.some((p) => !Number.isFinite(p.rate) || p.rate < 0)) return setError("Enter each price as a number, like 12.50");
    if (await run(api<BillDetail>(`/bills/${id}/missing-prices`, { method: "POST", body: { prices } }))) setRates({});
  }
  async function saveExtra(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const extraAmount = Number(f.get("amount") || 0);
    if (!Number.isFinite(extraAmount) || extraAmount < 0) return setError("Enter the charge as a number");
    if (await run(api<BillDetail>(`/bills/${id}`, { method: "PATCH", body: { extraLabel: String(f.get("label") ?? ""), extraAmount } }))) setEditExtra(false);
  }
  async function cancel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
    if (await run(api<BillDetail>(`/bills/${id}/cancel`, { method: "POST", body: { reason } }))) setCancelling(false);
  }
  async function replace() {
    if (!bill) return;
    const made = await run(api<BillDetail>(`/bills/for-parcel/${bill.parcelId}`, { method: "POST" }));
    if (made) onOpen(made.id);
  }
  const print = () => openPrintable(`/bills/${id}/print`).catch((e) => setError(e.message));

  const st = bill ? BILL_STATUS[bill.status] : null;
  const unsent = !!bill && (bill.status === "draft" || bill.status === "ready");
  const missing = bill?.lines.filter((l) => l.priceMissing) ?? [];

  return (
    <Dialog
      size="lg" onClose={onClose}
      title={bill ? (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{bill.number}</span>
          {st && <span className={`pill ${st.pill}`}>{st.label}</span>}
          {owes(bill) && <PaidPill bill={bill} />}
        </span>
      ) : "Bill"}
      sub={bill && <>{bill.client} · dated {fmtDay(bill.date, today)} · due {fmtDay(bill.dueOn, today)}{bill.sentAt && ` · sent ${fmtStamp(bill.sentAt)}`}</>}
      footer={bill && (
        <>
          <button className="btn btn-sm" onClick={print}><Icon name="bill" size={15} />Print / Save as PDF</button>
          {canEdit && bill.canReplace && <button className="btn btn-pri btn-sm" disabled={busy} onClick={replace}><Icon name="plus" size={15} />Make a new bill for this parcel</button>}
          {canEdit && bill.status !== "cancelled" && !cancelling && (
            <button className="btn btn-ghost btn-sm ml-auto !text-urgfg" onClick={() => setCancelling(true)}>Cancel bill</button>
          )}
        </>
      )}
    >
      {!bill ? (
        error ? <Banner text={error} /> : <div className="h-64 rounded-lg bg-s2 animate-pulse" />
      ) : (
        <div className="flex flex-col gap-5">
          <Banner text={error} />
          {bill.status === "cancelled" && <Banner tone="att" text={`Cancelled: ${bill.cancelReason}. The number ${bill.number} stays used and is never given to another bill.`} />}
          {bill.status === "draft" && bill.holdReasons.length > 0 && (
            <div role="status" className="rounded-lg border border-att/40 bg-att/10 text-attfg px-3.5 py-2.5 text-[13px]">
              <div className="font-semibold">This bill is a draft until:</div>
              <ul className="list-disc ml-5 mt-1">{bill.holdReasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          )}

          {cancelling && (
            <form onSubmit={cancel} className="rounded-lg border border-urg/40 bg-urg/5 p-3.5 flex flex-col gap-2.5">
              <div className="text-[13px]">Cancelling keeps the number {bill.number}. {bill.status === "sent" ? "Tell the client this bill is void." : "The parcel can then be billed again."}</div>
              <div className="flex flex-wrap gap-2">
                <input name="reason" className="inp flex-1 min-w-[200px]" placeholder="Reason, e.g. wrong GSTIN" required minLength={2} maxLength={300} autoFocus />
                <button className="btn btn-sm !bg-urg !text-priink !border-urg" disabled={busy}>Cancel this bill</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCancelling(false)}>Keep it</button>
              </div>
            </form>
          )}

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 rounded-lg border border-line p-3.5">
            <Fact label="Bill to">
              {bill.clientDetails.legalName || bill.client}
              {bill.clientDetails.billingAddress && <div className="text-[12.5px] text-mut whitespace-pre-line">{bill.clientDetails.billingAddress}</div>}
            </Fact>
            <Fact label="GSTIN / state">
              {bill.clientDetails.gstin || <span className="text-mut">No GSTIN</span>}
              <div className="text-[12.5px] text-mut">{bill.clientDetails.state || "No state"}</div>
            </Fact>
            <Fact label="Shipment">
              {bill.parcel ? (
                <>
                  {bill.parcel.courier === "local" ? "Local delivery" : <>Courier <span className="font-mono text-[12.5px]">{bill.parcel.awb}</span></>}
                  <div className="text-[12.5px] text-mut">Sent {fmtDay(bill.parcel.shippedOn, today)} · delivered {fmtDay(bill.parcel.deliveredOn, today)}</div>
                </>
              ) : "–"}
            </Fact>
            <Fact label="Order">
              {bill.orderRefs.length ? bill.orderRefs.join(", ") : <span className="text-mut">Extra pieces</span>}
              <div className="text-[12.5px] text-mut">Terms {bill.clientDetails.paymentTermsDays} days</div>
            </Fact>
          </section>

          <form onSubmit={savePrices} className="flex flex-col gap-3">
            <div className="rounded-lg border border-line overflow-x-auto">
              <table className="tbl min-w-[560px]">
                <thead><tr><th>Item</th><th>HSN</th><th className="!text-right">Qty</th><th>Price used</th><th className="!text-right">Rate</th><th className="!text-right">Amount</th></tr></thead>
                <tbody>
                  {bill.lines.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <div className="font-medium">{itemLabel(l.item, l.variant)}</div>
                        {l.orderRef && <div className="text-[12px] text-mut">Order {l.orderRef}</div>}
                      </td>
                      <td className="font-mono text-[12.5px] text-mut">{l.hsn || "–"}</td>
                      <td className="text-right tabular-nums">{l.qty}</td>
                      <td><span className="pill">{l.type === "bulk" ? "Bulk" : "Small"}</span></td>
                      <td className="text-right tabular-nums">
                        {!l.priceMissing ? rs(l.rate ?? 0) : canEdit ? (
                          <input
                            className="inp !w-28 !h-8 text-right tabular-nums ml-auto" inputMode="decimal" placeholder="Price?" aria-label={`${l.type} price for ${l.item}`}
                            value={rates[l.id] ?? ""} onChange={(e) => setRates((r) => ({ ...r, [l.id]: e.target.value }))}
                          />
                        ) : <span className="pill pill-urg">Price missing</span>}
                      </td>
                      <td className="text-right tabular-nums">{l.priceMissing ? <span className="text-mut">–</span> : rs(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canEdit && missing.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button className="btn btn-pri btn-sm" disabled={busy || Object.values(rates).every((v) => !v.trim())}><Icon name="check" size={15} />Save {missing.length === 1 ? "price" : "prices"} and recalculate</button>
                <span className="text-[12.5px] text-mut">Asked once: each price is saved to {bill.client}&apos;s price list for every later bill.</span>
              </div>
            )}
          </form>

          <section className="grid sm:grid-cols-2 gap-5">
            <div className="flex flex-col gap-3">
              {bill.payments.length > 0 && (
                <div>
                  <div className="lbl mb-1.5">Payments on this bill</div>
                  <ul className="rounded-lg border border-line divide-y divide-line">
                    {bill.payments.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                        <span className="tabular-nums text-mut">{fmtDay(p.date, today)}</span>
                        <span className="flex-1 truncate">{MODE[p.mode] ?? p.mode}{p.reference && <span className="text-mut"> · {p.reference}</span>}</span>
                        <span className="tabular-nums font-medium">{rs(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {unsent && canEdit && (
                editExtra ? (
                  <form onSubmit={saveExtra} className="rounded-lg border border-line p-3 flex flex-col gap-2.5">
                    <div className="lbl">Packaging / shipping charge</div>
                    <div className="flex flex-wrap gap-2">
                      <input name="label" className="inp flex-1 min-w-[150px]" placeholder="Label" maxLength={60} defaultValue={bill.extraLabel || "Packaging and shipping"} />
                      <input name="amount" className="inp !w-28 text-right tabular-nums" inputMode="decimal" placeholder="0.00" defaultValue={bill.extraAmount || ""} autoFocus />
                    </div>
                    <div className="flex gap-2">
                      <button className="btn btn-pri btn-sm" disabled={busy}>Save charge</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditExtra(false)}>Close</button>
                      <span className="text-[12px] text-mut self-center">Leave the amount empty to remove it. GST applies to it.</span>
                    </div>
                  </form>
                ) : (
                  <button className="btn btn-ghost btn-sm w-fit" onClick={() => setEditExtra(true)}>
                    <Icon name="plus" size={15} />{bill.extraAmount > 0 ? "Change the packaging / shipping charge" : "Add a packaging / shipping charge"}
                  </button>
                )
              )}
            </div>
            <dl className="text-[13.5px] tabular-nums flex flex-col gap-1.5 sm:pl-6">
              <Row label="Subtotal" value={rs(bill.subtotal)} />
              {bill.extraAmount > 0 && <Row label={bill.extraLabel || "Packaging and shipping"} value={rs(bill.extraAmount)} />}
              {bill.taxMode === "intra" && <><Row label={`CGST @ ${bill.gstRate / 2}%`} value={rs(bill.cgst)} /><Row label={`SGST @ ${bill.gstRate / 2}%`} value={rs(bill.sgst)} /></>}
              {bill.taxMode === "inter" && <Row label={`IGST @ ${bill.gstRate}%`} value={rs(bill.igst)} />}
              {bill.taxMode === "" && <Row label="GST" value={<span className="text-mut">not worked out yet</span>} />}
              <div className="flex justify-between gap-4 border-t border-line pt-2 mt-1 text-[15px] font-semibold"><dt>Total</dt><dd>{rs(bill.total)}</dd></div>
              {owes(bill) && bill.amountReceived > 0 && (
                <>
                  <Row label="Received" value={rs(bill.amountReceived)} />
                  <div className={`flex justify-between gap-4 font-semibold ${bill.balance > 0 ? "text-attfg" : "text-okfg"}`}><dt>{bill.balance > 0 ? "Still to pay" : "Paid in full"}</dt><dd>{rs(bill.balance)}</dd></div>
                </>
              )}
            </dl>
          </section>

          {bill.message && (
            <section className="flex flex-col gap-2.5 border-t border-line pt-4">
              <div className="flex items-baseline gap-2">
                <h3 className="font-semibold text-[14px]">Delivered + bill message</h3>
                <span className="text-[12.5px] text-mut">Prepared for you. Save the PDF and attach it in WhatsApp, then tap Send.</span>
              </div>
              <MessageBox share={bill.message}>
                {canEdit && bill.status === "ready" && (
                  <button className="btn btn-sm" disabled={busy} onClick={() => run(api<BillDetail>(`/bills/${id}/sent`, { method: "POST" }))}><Icon name="check" size={15} />Mark as sent</button>
                )}
                {bill.status === "sent" && <span className="pill pill-ok self-center"><Icon name="check" size={13} />Sent {fmtStamp(bill.sentAt)}</span>}
              </MessageBox>
            </section>
          )}
          {bill.reminder && (
            <section className="flex flex-col gap-2.5 border-t border-line pt-4">
              <div className="flex items-baseline gap-2">
                <h3 className="font-semibold text-[14px]">Payment reminder</h3>
                <span className="text-[12.5px] text-mut">{bill.overdue ? `${bill.daysOverdue} days overdue` : "Due today"}</span>
              </div>
              <MessageBox share={bill.reminder} />
            </section>
          )}
        </div>
      )}
    </Dialog>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex justify-between gap-4"><dt className="text-mut">{label}</dt><dd>{value}</dd></div>;
}
