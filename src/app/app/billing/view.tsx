"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api, inr } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Banner, Kpi, KpiSkeleton } from "../orders/shared";
import { BillsTab } from "./bills";
import { PaymentsTab, RecordPaymentDialog } from "./payments";
import { PriceListTab } from "./prices";
import { Tabs, type BillRow, type ClientOpt, type ItemOpt, type PaymentRow, type Summary } from "./shared";
import { StatementsTab } from "./statements";

type Tab = "bills" | "payments" | "prices" | "statements";

export default function BillingView() {
  const { session } = useSession();
  const role = session.user.role;
  // Spec "Who can do what": owner and accountant edit, manager views, operator and packer have no access.
  const canView = role === "tenant_admin" || role === "accountant" || role === "manager";
  const canEdit = role === "tenant_admin" || role === "accountant";
  const enabled = session.tenant!.modules.includes("billing");
  const on = enabled && canView;

  const [summary, setSummary] = useState<Summary | null>(null);
  const [bills, setBills] = useState<BillRow[] | null>(null);
  const [payments, setPayments] = useState<PaymentRow[] | null>(null);
  const [clients, setClients] = useState<ClientOpt[] | null>(null);
  const [items, setItems] = useState<ItemOpt[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("bills");
  const [recording, setRecording] = useState(false);
  const [version, setVersion] = useState(0);

  const load = useCallback(() => {
    const fail = (e: Error) => setError(e.message);
    // The bill list makes the bill for any parcel delivered since the last look; the figures follow it.
    api<BillRow[]>("/bills")
      .then((b) => { setBills(b); setError(""); return api<Summary>("/billing/summary").then(setSummary); })
      .catch(fail);
    api<PaymentRow[]>("/payments").then(setPayments).catch(fail);
  }, []);
  useEffect(() => {
    if (!on) return;
    api<ClientOpt[]>("/clients").then(setClients).catch((e) => setError(e.message));
    api<ItemOpt[]>("/items").then(setItems).catch((e) => setError(e.message));
  }, [on]);
  useEffect(() => {
    if (!on) return;
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [on, load]);

  const changed = useCallback(() => { load(); setVersion((v) => v + 1); }, [load]);

  if (!enabled) {
    return (<><PageHeader title="Billing" /><p className="p-8 text-mut">Billing is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }
  if (!canView) {
    return (
      <>
        <PageHeader title="Billing" />
        <main className="p-4 sm:p-6 w-full">
          <div className="card px-6 py-12 text-center flex flex-col items-center gap-2.5">
            <span className="grid place-items-center w-12 h-12 rounded-xl bg-s2 text-mut"><Icon name="shield" size={24} /></span>
            <h2 className="font-semibold text-[16px] mt-1">You do not have access to Billing</h2>
            <p className="text-mut text-[13.5px] max-w-md">Prices, bills and payments are open to the owner, the accountant and the manager. Ask your farm&apos;s owner if you need to see them.</p>
          </div>
        </main>
      </>
    );
  }

  const ready = !!(summary && bills && payments && clients && items);
  const today = summary?.today ?? "";
  const toSend = summary?.billsReadyToSend ?? 0;
  const missing = summary?.priceMissingBills ?? 0;

  return (
    <>
      <PageHeader title="Billing" sub={summary ? `${inr(summary.owed)} owed to you · ${toSend} ${toSend === 1 ? "bill" : "bills"} ready to send` : undefined}>
        {!canEdit && <span className="pill">View only</span>}
        {canEdit && ready && <button className="btn btn-pri btn-sm" onClick={() => setRecording(true)}><Icon name="plus" size={15} />Record payment</button>}
      </PageHeader>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        <Banner text={error} />

        {!summary ? (!error && <KpiSkeleton />) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi icon="bill" label="Owed to you" value={inr(summary.owed)} tone={summary.owed > 0 ? "pri" : "ok"} />
            <Kpi icon="clock" label="Overdue" value={inr(summary.overdue)} tone={summary.overdue > 0 ? "urg" : "ok"} hint={summary.overdueBills ? `${summary.overdueBills} ${summary.overdueBills === 1 ? "bill" : "bills"}` : undefined} />
            <Kpi icon="chart" label="Billed this month" value={inr(summary.billedThisMonth)} />
            <Kpi icon="check" label="Received this month" value={inr(summary.receivedThisMonth)} tone="ok" />
          </div>
        )}

        {summary && missing > 0 && tab !== "bills" && (
          <Banner tone="att" text={`${missing} ${missing === 1 ? "bill is" : "bills are"} waiting for a price. Open the Bills tab, filter Draft, and type the missing price once.`} />
        )}

        {!ready ? (!error && <div className="card h-72 animate-pulse !bg-s2" />) : (
          <>
            <Tabs
              tabs={[["bills", "Bills", bills!.length], ["payments", "Payments", payments!.length], ["prices", "Price list"], ["statements", "Statements"]] as const}
              value={tab} onChange={setTab}
            />
            {tab === "bills" && (
              <>
                {missing > 0 && (
                  <Banner tone="att" text={`${missing} ${missing === 1 ? "bill is" : "bills are"} held as a draft because an item has no price. Open ${missing === 1 ? "it" : "each one"} and type the price once; it is saved to the price list.`} />
                )}
                <BillsTab bills={bills!} clients={clients!} today={today} canEdit={canEdit} onChanged={changed} />
              </>
            )}
            {tab === "payments" && <PaymentsTab payments={payments!} clients={clients!} today={today} canEdit={canEdit} onChanged={changed} onRecord={() => setRecording(true)} />}
            {tab === "prices" && <PriceListTab clients={clients!} items={items!} canEdit={canEdit} onChanged={changed} />}
            {tab === "statements" && <StatementsTab clients={clients!} today={today} version={version} />}
          </>
        )}
      </main>

      {recording && clients && (
        <RecordPaymentDialog clients={clients} today={today} onClose={() => setRecording(false)} onSaved={() => { setRecording(false); setTab("payments"); changed(); }} />
      )}
    </>
  );
}
