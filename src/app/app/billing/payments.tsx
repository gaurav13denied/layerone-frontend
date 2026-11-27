"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Dialog, Empty, Field, fmtDay } from "../orders/shared";
import { MODE, rs, type ClientOpt, type PaymentRow, type Preview } from "./shared";

/** Payments: every receipt and the bills it settled. */
export function PaymentsTab({ payments, clients, today, canEdit, onChanged, onRecord }: {
  payments: PaymentRow[]; clients: ClientOpt[]; today: string; canEdit: boolean; onChanged: () => void; onRecord: () => void;
}) {
  const [clientId, setClientId] = useState("");
  const [q, setQ] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState("");

  const needle = q.trim().toLowerCase();
  const shown = payments.filter((p) =>
    (!clientId || p.clientId === clientId) &&
    (!needle || [p.client, p.reference, MODE[p.mode], ...p.allocations.map((a) => a.number)].some((v) => v.toLowerCase().includes(needle))));
  const paying = clients.filter((c) => payments.some((p) => p.clientId === c.id));

  async function remove(id: string) {
    setError("");
    try {
      await api(`/payments/${id}`, { method: "DELETE" });
      setRemoving(null);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (payments.length === 0) {
    return (
      <Empty
        icon="check" title="No payments recorded yet"
        text="Record money as it comes in. One payment can settle several bills: pick the bills the client named, or let the app fill the oldest first."
        action={canEdit && <button className="btn btn-pri" onClick={onRecord}><Icon name="plus" size={16} />Record payment</button>}
      />
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <Banner text={error} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-[13px] text-mut tabular-nums">
          {shown.length} {shown.length === 1 ? "payment" : "payments"} · {rs(shown.reduce((s, p) => s + p.amount, 0))} received
        </div>
        <select className="inp sm:!w-52 sm:ml-auto" aria-label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="">All clients</option>
          {paying.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="search" className="inp sm:!w-60" placeholder="Search client, reference or bill" aria-label="Search payments" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl min-w-[900px]">
          <thead>
            <tr><th>Date</th><th>Client</th><th>Mode</th><th>Reference</th><th className="!text-right">Received</th><th className="!text-right">TDS</th><th>Settled</th>{canEdit && <th />}</tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={8} className="text-mut text-center !py-8">No payments match.</td></tr>}
            {shown.map((p) => (
              <tr key={p.id}>
                <td className="tabular-nums whitespace-nowrap">{fmtDay(p.date, today)}</td>
                <td className="font-semibold max-w-[200px] truncate">{p.client}</td>
                <td><span className="pill">{MODE[p.mode]}</span></td>
                <td className="font-mono text-[12.5px] text-mut max-w-[180px] truncate">{p.reference || "–"}</td>
                <td className="text-right tabular-nums font-medium">{rs(p.amount)}</td>
                <td className="text-right tabular-nums text-mut">{p.tdsDeducted > 0 ? rs(p.tdsDeducted) : "–"}</td>
                <td className="max-w-[320px]">
                  <div className="flex flex-wrap gap-1">
                    {p.allocations.map((a) => <span key={a.billId} className="pill" title={rs(a.amount)}><span className="font-mono">{a.number}</span> · {rs(a.amount)}</span>)}
                    {p.unallocated > 0 && <span className="pill pill-att">{rs(p.unallocated)} not on a bill</span>}
                  </div>
                </td>
                {canEdit && (
                  <td className="text-right whitespace-nowrap">
                    {removing === p.id ? (
                      <span className="inline-flex gap-1.5">
                        <button className="btn btn-sm !text-urgfg" onClick={() => remove(p.id)}>Remove payment</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => setRemoving(null)}>Keep</button>
                      </span>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => setRemoving(p.id)} title="Remove this payment; its bills go back to unpaid">Remove</button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));

/** Record payment: where the money goes is shown before saving. */
export function RecordPaymentDialog({ clients, today, onClose, onSaved }: {
  clients: ClientOpt[]; today: string; onClose: () => void; onSaved: () => void;
}) {
  const [clientId, setClientId] = useState("");
  const [amount, setAmount] = useState("");
  const [tds, setTds] = useState("");
  const [picks, setPicks] = useState<Record<string, string>>({}); // billId -> amount typed ("" = as much as it needs)
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const amountN = num(amount);
  const tdsN = num(tds);
  const valid = !!clientId && Number.isFinite(amountN) && Number.isFinite(tdsN) && amountN >= 0 && tdsN >= 0 && amountN + tdsN > 0;
  const picked = Object.keys(picks);
  const allocations = (order: string[]) =>
    order.filter((id) => id in picks).map((billId) => (picks[billId].trim() === "" ? { billId } : { billId, amount: Number(picks[billId]) }));
  const order = preview?.openBills.map((b) => b.id) ?? picked;
  const body = { clientId, amount: amountN, tdsDeducted: tdsN, ...(picked.length ? { allocations: allocations(order) } : {}) };
  const key = valid ? JSON.stringify(body) : "";

  useEffect(() => {
    if (!key) return;
    let stale = false;
    const t = setTimeout(() => {
      api<Preview>("/payments/preview", { method: "POST", body: JSON.parse(key) })
        .then((p) => { if (!stale) { setPreview(p); setPreviewError(""); } })
        .catch((e) => { if (!stale) setPreviewError(e.message); });
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [key]);

  const pickClient = (id: string) => { setClientId(id); setPicks({}); setPreview(null); setPreviewError(""); };
  const toggle = (id: string) => setPicks((p) => {
    const next = { ...p };
    if (id in next) delete next[id];
    else next[id] = "";
    return next;
  });

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/payments", { method: "POST", body: { ...body, date: String(f.get("date")), mode: String(f.get("mode")), reference: String(f.get("reference") ?? "") } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const show = valid ? preview : null;
  return (
    <Dialog size="md" title="Record payment" sub="One payment can settle several bills." onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Banner text={error} />
        <div className="grid sm:grid-cols-2 gap-3.5">
          <Field label="Client" className="sm:col-span-2">
            <select className="inp" required value={clientId} onChange={(e) => pickClient(e.target.value)} autoFocus>
              <option value="">Pick a client</option>
              {clients.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Amount received (₹)">
            <input className="inp tabular-nums" inputMode="decimal" placeholder="0.00" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="TDS deducted (₹)" hint="Counts toward settling the bill.">
            <input className="inp tabular-nums" inputMode="decimal" placeholder="0.00" value={tds} onChange={(e) => setTds(e.target.value)} />
          </Field>
          <Field label="Date"><input name="date" type="date" className="inp" required defaultValue={today} max={today} /></Field>
          <Field label="Mode">
            <select name="mode" className="inp" defaultValue="upi">
              <option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option>
            </select>
          </Field>
          <Field label="Reference" className="sm:col-span-2"><input name="reference" className="inp" placeholder="UTR, cheque or note" maxLength={80} /></Field>
        </div>

        <section className="flex flex-col gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="font-semibold text-[13.5px]">Where it goes</h3>
            <span className="text-[12.5px] text-mut">{picked.length ? "The bills you ticked, in order." : "Oldest bill first. Tick bills to choose them yourself."}</span>
          </div>
          <Banner text={valid ? previewError : ""} tone="att" />
          {!valid ? (
            <p className="text-[13px] text-mut rounded-lg border border-dashed border-line px-3.5 py-4">Pick the client and type the amount to see which bills it settles.</p>
          ) : !show ? (
            !previewError && <div className="h-24 rounded-lg bg-s2 animate-pulse" />
          ) : show.openBills.length === 0 ? (
            <p className="text-[13px] text-mut rounded-lg border border-dashed border-line px-3.5 py-4">This client has no unpaid bills. The payment will be kept as an advance.</p>
          ) : (
            <div className="rounded-lg border border-line overflow-x-auto">
              <table className="tbl min-w-[520px]">
                <thead><tr><th /><th>Bill</th><th>Due</th><th className="!text-right">Balance</th><th className="!text-right">This payment</th><th className="!text-right">Left after</th></tr></thead>
                <tbody>
                  {show.openBills.map((b) => {
                    const on = b.id in picks;
                    return (
                      <tr key={b.id}>
                        <td className="!pr-0 w-8"><input type="checkbox" aria-label={`Pick bill ${b.number}`} checked={on} onChange={() => toggle(b.id)} /></td>
                        <td className="font-mono text-[12.5px]">{b.number}</td>
                        <td className="tabular-nums whitespace-nowrap">{fmtDay(b.dueOn, today)}{b.overdue && <span className="pill pill-urg ml-1.5">Overdue</span>}</td>
                        <td className="text-right tabular-nums">{rs(b.balance)}</td>
                        <td className="text-right tabular-nums">
                          {on ? (
                            <input
                              className="inp !w-28 !h-8 text-right tabular-nums ml-auto" inputMode="decimal" aria-label={`Amount for bill ${b.number}`}
                              placeholder={b.allocated ? b.allocated.toFixed(2) : "0.00"} value={picks[b.id]} onChange={(e) => setPicks((p) => ({ ...p, [b.id]: e.target.value }))}
                            />
                          ) : b.allocated > 0 ? <span className="font-medium">{rs(b.allocated)}</span> : <span className="text-dim">–</span>}
                        </td>
                        <td className="text-right tabular-nums">
                          {b.allocated > 0
                            ? b.balance - b.allocated < 0.005 ? <span className="pill pill-ok">Paid</span> : <span className="text-attfg">{rs(b.balance - b.allocated)}</span>
                            : <span className="text-mut">{rs(b.balance)}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {show && (
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] tabular-nums">
              <span>Settles <span className="font-semibold">{rs(show.total - show.unallocated)}</span> of {rs(show.total)}{tdsN > 0 && <span className="text-mut"> (incl. TDS {rs(tdsN)})</span>}</span>
              {show.unallocated > 0 && <span className="text-attfg">{rs(show.unallocated)} is not put on any bill</span>}
            </div>
          )}
        </section>

        <div className="flex gap-2 justify-end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
          <button className="btn btn-pri" disabled={busy || !valid || (valid && !!previewError)}><Icon name="check" size={16} />Save payment</button>
        </div>
      </form>
    </Dialog>
  );
}
