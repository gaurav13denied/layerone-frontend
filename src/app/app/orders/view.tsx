"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { NewOrderDialog, type OrdersMeta } from "./new-order";
import { OrderDrawer, type OrderRow } from "./order-detail";
import { Paperclip } from "./po-file";
import {
  Banner, DuePill, Empty, Kpi, KpiSkeleton, MarkerCell, NeedsCrm, ORDER_STATUS, STAGES,
  addDays, type ClientLite, type ItemLite,
} from "./shared";

interface Data {
  kpis: { openOrders: number; dueThisWeek: number; overdue: number; piecesToPrint: number };
  orders: OrderRow[];
}

const STATUS_FILTERS = [
  ["active", "Open orders"], ["all", "All orders"], ["open", "Open"], ["in_production", "In production"], ["part_sent", "Part sent"],
  ["sent", "Sent"], ["closed", "Closed"], ["short_closed", "Short-closed"], ["cancelled", "Cancelled"],
] as const;
const DUE_FILTERS = [["any", "Any due date"], ["overdue", "Overdue"], ["week", "Due this week"], ["next14", "Due in 14 days"]] as const;

/** Sunday of the week (Monday start) that holds `day`. */
function weekEnd(day: string) {
  const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, 6 - dow);
}

export default function OrdersView() {
  const { session } = useSession();
  const role = session.user.role;
  const canEdit = role === "tenant_admin" || role === "manager";
  const canHarvest = canEdit || role === "operator";
  const enabled = session.tenant!.modules.includes("orders");

  const [meta, setMeta] = useState<OrdersMeta | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [clients, setClients] = useState<ClientLite[] | null>(null);
  const [items, setItems] = useState<ItemLite[] | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("active");
  const [clientId, setClientId] = useState("");
  const [due, setDue] = useState("any");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  /** Shown in the order just saved, e.g. when its PO file did not upload. */
  const [openNotice, setOpenNotice] = useState("");
  const openOrder = (id: string, notice = "") => { setOpenNotice(notice); setOpenId(id); };

  const today = meta?.today;
  const load = useCallback(() => {
    const p = new URLSearchParams({ status });
    if (clientId) p.set("clientId", clientId);
    if (today && due === "overdue") p.set("dueTo", addDays(today, -1));
    if (today && due === "week") { p.set("dueFrom", today); p.set("dueTo", weekEnd(today)); }
    if (today && due === "next14") { p.set("dueFrom", today); p.set("dueTo", addDays(today, 14)); }
    api<Data>(`/orders?${p}`).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, [status, clientId, due, today]);

  useEffect(() => {
    if (!enabled) return;
    api<OrdersMeta>("/orders/meta").then(setMeta).catch((e) => setError(e.message));
    api<ClientLite[]>("/clients").then(setClients).catch((e) => setError(e.message));
    api<ItemLite[]>("/items").then(setItems).catch((e) => setError(e.message));
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [enabled, load]);

  if (!enabled) {
    return (<><PageHeader title="Orders" /><p className="p-8 text-mut">Orders is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }

  const needle = q.trim().toLowerCase();
  const shown = data?.orders.filter((o) =>
    !needle || [o.ref, o.reference, o.poNumber, `#${o.number}`, o.client, ...o.items].some((v) => v.toLowerCase().includes(needle)));
  const activeClients = clients?.filter((c) => c.active) ?? [];
  const activeItems = items?.filter((i) => i.active) ?? [];
  const ready = !!(meta && data && clients && items);
  const needsCrm = ready && (activeClients.length === 0 || activeItems.length === 0);
  const pristine = status === "active" && !clientId && due === "any" && !needle;
  // Overdue only makes sense for orders still in play.
  const pickDue = (v: string) => { setDue(v); if (v !== "any" && status !== "active") setStatus("active"); };

  return (
    <>
      <PageHeader title="Orders" sub={data ? `${data.kpis.openOrders} open · ${data.kpis.piecesToPrint.toLocaleString("en-IN")} pieces left to print` : undefined}>
        {canEdit && ready && !needsCrm && (
          <button className="btn btn-pri btn-sm" onClick={() => setAdding(true)}><Icon name="plus" size={15} />New order</button>
        )}
      </PageHeader>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        <Banner text={error} />

        {!data ? (!error && <KpiSkeleton />) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi icon="orders" label="Open orders" value={data.kpis.openOrders} />
            <Kpi icon="cal" label="Due this week" value={data.kpis.dueThisWeek} tone={data.kpis.dueThisWeek ? "att" : "pri"} />
            <Kpi icon="clock" label="Overdue" value={data.kpis.overdue} tone={data.kpis.overdue ? "urg" : "ok"} />
            <Kpi icon="printer" label="Pieces left to print" value={data.kpis.piecesToPrint.toLocaleString("en-IN")} />
          </div>
        )}

        {!ready && !error && <div className="card h-72 animate-pulse !bg-s2" />}

        {ready && needsCrm && data!.orders.length === 0 && pristine ? (
          <NeedsCrm clients={activeClients.length} items={activeItems.length} what="Orders" />
        ) : ready && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <select className="inp !w-auto" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUS_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <select className="inp !w-auto max-w-[220px]" aria-label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">All clients</option>
                {clients!.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className="inp !w-auto" aria-label="Due date" value={due} onChange={(e) => pickDue(e.target.value)}>
                {DUE_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {!pristine && (
                <button className="btn btn-ghost btn-sm" onClick={() => { setStatus("active"); setClientId(""); setDue("any"); setQ(""); }}>Clear filters</button>
              )}
              <input type="search" className="inp sm:!w-72 sm:ml-auto" placeholder="Search reference, PO, client or item" aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>

            {shown!.length === 0 && pristine ? (
              <Empty
                icon="orders" title="No open orders"
                text={canEdit ? "Type in an order as it comes in. The app then tracks it through printed, sent, delivered, billed and paid." : "Orders appear here as soon as the owner or a manager enters them."}
                action={<>
                  {canEdit && !needsCrm && <button className="btn btn-pri" onClick={() => setAdding(true)}><Icon name="plus" size={16} />New order</button>}
                  <button className="btn btn-ghost" onClick={() => setStatus("all")}>Show finished orders</button>
                </>}
              />
            ) : (
              <div className="card overflow-x-auto">
                <table className="tbl min-w-[980px]">
                  <thead>
                    <tr>
                      <th>Order</th><th>Client</th><th>Status</th>
                      {STAGES.map((s) => <th key={s.key}>{s.label}</th>)}
                      <th className="!text-right">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown!.length === 0 && <tr><td colSpan={9} className="text-mut text-center !py-8">No orders match these filters.</td></tr>}
                    {shown!.map((o) => {
                      const st = ORDER_STATUS[o.status] ?? ORDER_STATUS.open;
                      const dim = o.status === "cancelled" ? "opacity-55" : "";
                      return (
                        <tr key={o.id} onClick={() => openOrder(o.id)} className={`cursor-pointer ${dim}`}>
                          <td className="max-w-[280px]">
                            <button className="font-semibold text-left hover:text-pri" onClick={(e) => { e.stopPropagation(); openOrder(o.id); }}>{o.ref}</button>
                            {o.hasPoFile && (
                              <span className="inline-block align-middle ml-1.5 text-mut" role="img" aria-label="PO file attached" title="PO file attached"><Paperclip /></span>
                            )}
                            <div className="text-[12px] text-mut truncate">
                              {o.items.slice(0, 2).join(", ")}{o.items.length > 2 && ` +${o.items.length - 2}`} · {o.ordered.toLocaleString("en-IN")} pcs · <span className="capitalize">{o.type}</span>
                            </div>
                          </td>
                          <td className="max-w-[200px] truncate">{o.client}</td>
                          <td><span className={`pill ${st.pill}`}>{st.label}</span></td>
                          {STAGES.map((s) => <td key={s.key}><MarkerCell label={s.label} value={o[s.key]} total={o.ordered} /></td>)}
                          <td className="text-right"><DuePill due={o.dueDate} today={meta!.today} status={o.status} risk={o.risk} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      {adding && meta && clients && items && (
        <NewOrderDialog meta={meta} clients={clients} items={items} onClose={() => setAdding(false)}
          onSaved={(id, notice) => { setAdding(false); load(); openOrder(id, notice); }} />
      )}
      {openId && meta && (
        <OrderDrawer key={openId} id={openId} meta={meta} items={items ?? []} notice={openNotice} canEdit={canEdit} canHarvest={canHarvest} onClose={() => setOpenId(null)} onChanged={load} />
      )}
    </>
  );
}
