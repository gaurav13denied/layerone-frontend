"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import {
  Banner, DELIVERY_STATUS, Empty, Kpi, KpiSkeleton, NEXT_STEP, NeedsCrm, fmtDay, itemLabel,
  type ClientLite, type ItemLite,
} from "../orders/shared";
import { LogParcelDialog, type DeliveryMeta, type Stock, type StockLocation } from "./log-parcel";
import { ParcelDialog, type ParcelRow } from "./parcel-dialog";

interface Summary { piecesReady: number; parcelsInTransit: number; late: number; deliveredThisWeek: number; returned: number }

const FILTERS = [["all", "All"], ["moving", "On the way"], ["late", "Late"], ["delivered", "Delivered"], ["returned", "Returned"]] as const;
type Filter = (typeof FILTERS)[number][0];
const isMoving = (p: ParcelRow) => p.deliveryStatus !== "delivered" && p.deliveryStatus !== "returned";

/** Printed stock at one location, one card per client with a Ship button. */
function StockGroup({ loc, today, canEdit, onShip }: { loc: StockLocation; today: string; canEdit: boolean; onShip: (clientId: string) => void }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
      {loc.clients.map((c) => (
        <div key={c.clientId} className="card flex flex-col min-w-0">
          <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
            <span className="grid place-items-center w-8 h-8 rounded-lg bg-s2 text-[11px] font-semibold text-mut flex-none">
              {c.client.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[14px] truncate">{c.client}</div>
              <div className="text-[12px] text-mut tabular-nums">{c.pieces.toLocaleString("en-IN")} {c.pieces === 1 ? "piece" : "pieces"} ready</div>
            </div>
            {canEdit && loc.active && (
              <button className="btn btn-pri btn-sm" onClick={() => onShip(c.clientId)}><Icon name="truck" size={15} />Ship</button>
            )}
          </div>
          <ul className="border-t border-line divide-y divide-line">
            {c.lines.map((l) => (
              <li key={l.orderLineId} className="flex items-center gap-3 px-4 py-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] truncate">{itemLabel(l.item, l.variant)}</div>
                  <div className="text-[12px] text-mut">Order {l.orderRef} · due {fmtDay(l.dueDate, today)}</div>
                </div>
                <span className="tabular-nums font-medium text-[13.5px]">{l.qty}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default function DeliveryView() {
  const { session } = useSession();
  const role = session.user.role;
  const canEdit = role === "tenant_admin" || role === "manager" || role === "packer";
  const enabled = session.tenant!.modules.includes("delivery");

  const [meta, setMeta] = useState<DeliveryMeta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [stock, setStock] = useState<Stock | null>(null);
  const [parcels, setParcels] = useState<ParcelRow[] | null>(null);
  const [clients, setClients] = useState<ClientLite[] | null>(null);
  const [items, setItems] = useState<ItemLite[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [logging, setLogging] = useState<null | { clientId: string; locationId: string } | "blank">(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(() => {
    const fail = (e: Error) => setError(e.message);
    api<Summary>("/delivery/summary").then(setSummary).catch(fail);
    api<Stock>("/delivery/stock").then(setStock).catch(fail);
    api<ParcelRow[]>("/parcels").then(setParcels).catch(fail);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    api<DeliveryMeta>("/delivery/meta").then(setMeta).catch((e) => setError(e.message));
    api<ClientLite[]>("/clients").then(setClients).catch((e) => setError(e.message));
    api<ItemLite[]>("/items").then(setItems).catch((e) => setError(e.message));
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [enabled, load]);

  const act = async (p: Promise<unknown>) => {
    setError("");
    await p.catch((e) => setError(e.message));
    load();
  };

  if (!enabled) {
    return (<><PageHeader title="Stock & delivery" /><p className="p-8 text-mut">Stock &amp; delivery is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }

  const ready = !!(meta && summary && stock && parcels && clients && items);
  const activeClients = clients?.filter((c) => c.active).length ?? 0;
  const activeItems = items?.filter((i) => i.active).length ?? 0;
  const brandNew = ready && parcels!.length === 0 && stock!.total === 0 && (activeClients === 0 || activeItems === 0);
  const stocked = stock?.locations.filter((l) => l.pieces > 0) ?? [];
  const multi = !!stock?.multiLocation || stocked.some((l) => !l.active);

  const needle = q.trim().toLowerCase();
  const shown = parcels?.filter((p) => {
    if (filter === "moving" && !isMoving(p)) return false;
    if (filter === "late" && !(p.late && isMoving(p))) return false;
    if ((filter === "delivered" || filter === "returned") && p.deliveryStatus !== filter) return false;
    return !needle || [p.awb, p.client, ...p.orderRefs, ...p.lines.map((l) => itemLabel(l.item, l.variant))].some((v) => v.toLowerCase().includes(needle));
  });
  const count = (f: Filter) => parcels?.filter((p) =>
    f === "all" ? true : f === "moving" ? isMoving(p) : f === "late" ? p.late && isMoving(p) : p.deliveryStatus === f).length ?? 0;

  return (
    <>
      <PageHeader title="Stock & delivery" sub={summary ? `${summary.piecesReady.toLocaleString("en-IN")} pieces ready to ship · ${summary.parcelsInTransit} on the way` : undefined}>
        {canEdit && ready && !brandNew && (
          <button className="btn btn-pri btn-sm" onClick={() => setLogging("blank")}><Icon name="plus" size={15} />Log parcel</button>
        )}
      </PageHeader>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        <Banner text={error} />

        {!summary ? (!error && <KpiSkeleton />) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi icon="layers" label="Pieces ready to ship" value={summary.piecesReady.toLocaleString("en-IN")} />
            <Kpi icon="truck" label="Parcels on the way" value={summary.parcelsInTransit} />
            <Kpi icon="clock" label="Late" value={summary.late} tone={summary.late ? "urg" : "ok"} hint={summary.returned ? `${summary.returned} returned` : undefined} />
            <Kpi icon="check" label="Delivered this week" value={summary.deliveredThisWeek} tone="ok" />
          </div>
        )}

        {!ready && !error && <div className="card h-72 animate-pulse !bg-s2" />}

        {ready && brandNew && <NeedsCrm clients={activeClients} items={activeItems} what="Parcels" />}

        {ready && !brandNew && (
          <>
            {/* ---------- printed stock ---------- */}
            <section className="flex flex-col gap-3">
              <div className="flex items-baseline gap-2">
                <h2 className="font-semibold text-[14px]">Printed stock, ready to ship</h2>
                <span className="text-[12.5px] text-mut">Printed pieces not yet in a parcel</span>
              </div>
              {stocked.length === 0 ? (
                <Empty
                  icon="layers" title="Nothing is waiting to ship"
                  text="Pieces show up here as soon as they are recorded as printed on an order. From here one tap logs the parcel."
                  action={<Link href="/app/orders" className="btn btn-ghost"><Icon name="orders" size={16} />Go to Orders</Link>}
                />
              ) : multi ? (
                stocked.map((loc) => (
                  <div key={loc.id} className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="chip !w-7 !h-7"><Icon name="building" size={15} /></span>
                      <h3 className="font-semibold text-[13.5px]">{loc.name}</h3>
                      {loc.courier && <span className="pill">{loc.courier === "local" ? "Local delivery" : "Courier"}</span>}
                      {!loc.active && <span className="pill pill-att">Location switched off</span>}
                      <span className="text-[12.5px] text-mut tabular-nums">{loc.pieces.toLocaleString("en-IN")} pieces</span>
                    </div>
                    <StockGroup loc={loc} today={meta!.today} canEdit={canEdit} onShip={(clientId) => setLogging({ clientId, locationId: loc.id })} />
                  </div>
                ))
              ) : (
                <StockGroup loc={stocked[0]} today={meta!.today} canEdit={canEdit} onShip={(clientId) => setLogging({ clientId, locationId: stocked[0].id })} />
              )}
            </section>

            {/* ---------- parcels ---------- */}
            <section className="flex flex-col gap-3 mt-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-[14px] mr-1">Parcels</h2>
                <div role="tablist" className="flex gap-0.5 p-0.5 rounded-lg bg-s1 border border-line">
                  {FILTERS.map(([f, label]) => (
                    <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
                      className={`h-7 px-2.5 rounded-md text-[12.5px] font-medium ${filter === f ? "bg-s3 text-fg" : "text-mut hover:text-fg"}`}>
                      {label}<span className="ml-1.5 tabular-nums text-dim">{count(f)}</span>
                    </button>
                  ))}
                </div>
                <input type="search" className="inp sm:!w-64 sm:ml-auto" placeholder="Search AWB, client, order or item" aria-label="Search parcels" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>

              {parcels!.length === 0 ? (
                <Empty
                  icon="truck" title="No parcels yet"
                  text="Log a parcel when printed pieces leave the farm. Courier parcels are tracked until delivered; local deliveries count as delivered when logged."
                  action={canEdit && <button className="btn btn-pri" onClick={() => setLogging("blank")}><Icon name="plus" size={16} />Log parcel</button>}
                />
              ) : (
                <div className="card overflow-x-auto">
                  <table className="tbl min-w-[960px]">
                    <thead>
                      <tr><th>Shipped</th><th>Client</th><th>Items</th><th>Courier / AWB</th><th>Status</th><th>Expected</th><th>Message</th>{canEdit && <th />}</tr>
                    </thead>
                    <tbody>
                      {shown!.length === 0 && <tr><td colSpan={8} className="text-mut text-center !py-8">No parcels match.</td></tr>}
                      {shown!.map((p) => {
                        const st = DELIVERY_STATUS[p.deliveryStatus] ?? DELIVERY_STATUS.booked;
                        const next = NEXT_STEP[p.deliveryStatus];
                        return (
                          <tr key={p.id} className="cursor-pointer" onClick={() => setOpenId(p.id)}>
                            <td className="tabular-nums whitespace-nowrap">{fmtDay(p.shippedOn, meta!.today)}</td>
                            <td className="max-w-[180px]">
                              <button className="font-semibold text-left hover:text-pri truncate max-w-full" onClick={(e) => { e.stopPropagation(); setOpenId(p.id); }}>{p.client}</button>
                              {multi && <div className="text-[12px] text-mut truncate">from {p.location}</div>}
                            </td>
                            <td className="max-w-[260px]">
                              <div className="truncate">{p.lines.slice(0, 2).map((l) => `${itemLabel(l.item, l.variant)} – ${l.qty}`).join(", ")}{p.lines.length > 2 && ` +${p.lines.length - 2}`}</div>
                              <div className="text-[12px] text-mut truncate">{p.pieces} pcs{p.orderRefs.length > 0 ? ` · order ${p.orderRefs.join(", ")}` : " · extra pieces"}</div>
                            </td>
                            <td>
                              {p.courier === "local" ? <span className="text-mut">Local delivery</span> : (
                                <a className="font-mono text-[13px] text-pri hover:underline" href={p.trackingLink ?? "#"} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{p.awb}</a>
                              )}
                            </td>
                            <td><span className={`pill ${st.pill}`}>{st.label}</span></td>
                            <td className="whitespace-nowrap">
                              {p.deliveredOn ? (
                                <span className="text-mut tabular-nums">Delivered {fmtDay(p.deliveredOn, meta!.today)}{p.daysTaken ? ` · ${p.daysTaken}d` : ""}</span>
                              ) : (
                                <span className="tabular-nums">{fmtDay(p.expectedBy, meta!.today)}</span>
                              )}
                              {p.late && isMoving(p) && <span className="pill pill-urg ml-2">Late</span>}
                            </td>
                            <td>
                              {p.trackingSentAt
                                ? <span className="pill pill-ok"><Icon name="check" size={13} />Sent</span>
                                : <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setOpenId(p.id); }}><Icon name="chat" size={14} />Send</button>}
                            </td>
                            {canEdit && (
                              <td className="text-right whitespace-nowrap">
                                {isMoving(p) && (
                                  <span className="inline-flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                                    {next && next !== "delivered" && (
                                      <button className="btn btn-ghost btn-sm" onClick={() => act(api(`/parcels/${p.id}/status`, { method: "POST", body: { status: next } }))}>{DELIVERY_STATUS[next].label}</button>
                                    )}
                                    <button className="btn btn-sm" onClick={() => act(api(`/parcels/${p.id}/status`, { method: "POST", body: { status: "delivered" } }))}><Icon name="check" size={14} />Delivered</button>
                                  </span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {logging && meta && stock && clients && items && (
        <LogParcelDialog
          meta={meta} stock={stock} clients={clients} items={items} preset={logging === "blank" ? undefined : logging}
          onClose={() => setLogging(null)}
          onSaved={(p) => { setLogging(null); load(); setOpenId(p.id); }}
        />
      )}
      {openId && meta && <ParcelDialog id={openId} meta={meta} canEdit={canEdit} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  );
}
