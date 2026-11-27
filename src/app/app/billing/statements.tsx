"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Empty, MessageBox, fmtDay } from "../orders/shared";
import { openPrintable, rs, type ClientOpt, type Statement } from "./shared";

/** Statements: a client's bills, payments and running balance for a date range. */
export function StatementsTab({ clients, today, version }: { clients: ClientOpt[]; today: string; version: number }) {
  const [clientId, setClientId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [st, setSt] = useState<Statement | null>(null);
  const [error, setError] = useState("");

  const range = `${from ? `from=${from}` : ""}${from && to ? "&" : ""}${to ? `to=${to}` : ""}`;
  const path = clientId ? `/clients/${clientId}/statement` : "";
  useEffect(() => {
    if (!path) return;
    let stale = false;
    api<Statement>(`${path}${range ? `?${range}` : ""}`)
      .then((s) => { if (!stale) { setSt(s); setError(""); } })
      .catch((e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [path, range, version]);

  const shown = clientId && st?.clientId === clientId ? st : null;
  const print = () => openPrintable(`${path}/print${range ? `?${range}` : ""}`).catch((e) => setError(e.message));

  return (
    <section className="flex flex-col gap-3">
      <div className="card p-3.5 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 min-w-[220px] flex-1 sm:flex-none">
          <span className="lbl">Client</span>
          <select className="inp" value={clientId} onChange={(e) => { setClientId(e.target.value); setError(""); }}>
            <option value="">Pick a client</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">From</span>
          <input type="date" className="inp" value={from || shown?.from || ""} max={to || today} onChange={(e) => setFrom(e.target.value)} disabled={!clientId} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">To</span>
          <input type="date" className="inp" value={to || shown?.to || ""} min={from || undefined} onChange={(e) => setTo(e.target.value)} disabled={!clientId} />
        </label>
        {(from || to) && <button className="btn btn-ghost btn-sm mb-0.5" onClick={() => { setFrom(""); setTo(""); }}>This financial year</button>}
        {shown && <button className="btn btn-sm sm:ml-auto mb-0.5" onClick={print}><Icon name="bill" size={15} />Print / Save as PDF</button>}
      </div>

      <Banner text={error} />

      {!clientId ? (
        <Empty icon="orders" title="Pick a client to see their statement" text="Bills, payments and the running balance for any date range. Print it, or send the prepared summary with one tap." />
      ) : !shown ? (
        !error && <div className="card h-64 animate-pulse !bg-s2" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              ["Opening balance", rs(shown.opening), ""],
              ["Billed", rs(shown.billed), ""],
              ["Received", rs(shown.received), shown.tds > 0 ? `+ TDS ${rs(shown.tds)}` : ""],
              [shown.closing < 0 ? "Advance with you" : "Balance due", rs(Math.abs(shown.closing)), ""],
            ] as const).map(([label, value, hint], i) => (
              <div key={label} className="card px-4 py-3">
                <div className="text-[12.5px] text-mut">{label}</div>
                <div className={`text-[19px] font-semibold tabular-nums tracking-tight mt-0.5 ${i === 3 && shown.closing > 0 ? "text-attfg" : ""}`}>{value}</div>
                {hint && <div className="text-[12px] text-mut tabular-nums">{hint}</div>}
              </div>
            ))}
          </div>

          <div className="card overflow-x-auto">
            <table className="tbl min-w-[680px]">
              <thead><tr><th>Date</th><th>Details</th><th className="!text-right">Billed</th><th className="!text-right">Paid</th><th className="!text-right">Balance</th></tr></thead>
              <tbody>
                <tr>
                  <td className="tabular-nums whitespace-nowrap">{fmtDay(shown.from, today)}</td>
                  <td className="text-mut">Opening balance</td><td /><td />
                  <td className="text-right tabular-nums">{rs(shown.opening)}</td>
                </tr>
                {shown.rows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`}>
                    <td className="tabular-nums whitespace-nowrap">{fmtDay(r.date, today)}</td>
                    <td>
                      <span className={`pill mr-2 ${r.kind === "bill" ? "pill-pri" : "pill-ok"}`}>{r.kind === "bill" ? "Bill" : "Payment"}</span>
                      <span className={r.kind === "bill" ? "font-mono text-[12.5px]" : ""}>{r.ref}</span>
                      {r.detail && <span className="text-mut text-[12.5px]"> · {r.detail}</span>}
                    </td>
                    <td className="text-right tabular-nums">{r.debit ? rs(r.debit) : ""}</td>
                    <td className="text-right tabular-nums text-okfg">{r.credit ? rs(r.credit) : ""}</td>
                    <td className="text-right tabular-nums font-medium">{rs(r.balance)}</td>
                  </tr>
                ))}
                {shown.rows.length === 0 && <tr><td colSpan={5} className="text-mut text-center !py-6">No bills or payments in this period.</td></tr>}
                <tr>
                  <td className="tabular-nums whitespace-nowrap font-semibold">{fmtDay(shown.to, today)}</td>
                  <td className="font-semibold">Closing balance</td>
                  <td className="text-right tabular-nums font-semibold">{rs(shown.billed)}</td>
                  <td className="text-right tabular-nums font-semibold">{rs(shown.received + shown.tds)}</td>
                  <td className="text-right tabular-nums font-semibold">{rs(shown.closing)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card p-4 flex flex-col gap-2.5">
            <div className="flex items-baseline gap-2">
              <h3 className="font-semibold text-[14px]">Send the statement</h3>
              <span className="text-[12.5px] text-mut">Prepared for you. Save the PDF and attach it in WhatsApp, then tap Send.</span>
            </div>
            <MessageBox share={shown.message} />
          </div>
        </>
      )}
    </section>
  );
}
