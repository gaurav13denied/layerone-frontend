"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api, inr } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CancelModal, ChannelModal, HistoryModal, ListingModal, OrderModal, ReturnCheckModal, ShelfModal, type ShelfAction } from "./modals";
import {
  ChannelBadge, Empty, GROUP_LABEL, Kpi, STATUS, Segments, channelStatus, dateTime, num, plural, shortDate,
  type Channel, type Listing, type Order, type Overview, type ShelfLoc, type ShelfRow,
} from "./ui";

type Tab = "orders" | "shelf" | "listings" | "channels";
type Open =
  | { k: "order" }
  | { k: "channel"; channel?: Channel }
  | { k: "listing"; listing?: Listing; channelId?: string }
  | { k: "cancel" | "returnCheck"; order: Order }
  | { k: "shelf"; action: ShelfAction; row?: ShelfRow; at?: ShelfLoc }
  | { k: "history"; row: ShelfRow }
  | null;
type Act = (path: string, body?: object) => void;

const IconBtn = ({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) => (
  <button aria-label={label} title={label} onClick={onClick} className="grid place-items-center w-[30px] h-[30px] rounded-lg text-mut hover:bg-s2 hover:text-fg"><Icon name={icon} size={16} /></button>
);

/* ---------- orders ---------- */

const OPEN_STATUSES = ["to_pack", "packed", "shipped"];
const isOpen = (o: Order) => OPEN_STATUSES.includes(o.status) || o.returnCheck === "pending";

function OrdersPanel({ orders, canEdit, multiLocation, busyId, act, onOpen }: {
  orders: Order[] | null; canEdit: boolean; multiLocation: boolean; busyId: string; act: Act; onOpen: (o: Open) => void;
}) {
  const [group, setGroup] = useState("all");
  const [show, setShow] = useState("open");
  const [q, setQ] = useState("");

  if (!orders) return <div className="h-72 rounded-[10px] bg-s3 animate-pulse" aria-busy="true" />;
  if (!orders.length) {
    return (
      <Empty icon="bag" title="No online orders yet"
        text="Marketplace APIs are not connected, so orders are added by hand: the marketplace order number, dispatch-by time and what was bought. Entering the same order number twice never makes a second order."
        action={canEdit && <button className="btn btn-pri mt-1" onClick={() => onOpen({ k: "order" })}><Icon name="plus" size={16} />Add order</button>} />
    );
  }

  const groups = ["amazon", "flipkart", "website", "other"].filter((g) => g !== "other" || orders.some((o) => o.group === "other"));
  const inGroup = orders.filter((o) => group === "all" || o.group === group);
  const needle = q.trim().toLowerCase();
  const shown = inGroup.filter((o) =>
    (show === "all" || (show === "open" ? isOpen(o) : o.status === show))
    && (!needle || [o.externalId, o.buyerCity, o.channelName, ...o.lines.flatMap((l) => [l.sku, l.itemName, l.title])].some((v) => v.toLowerCase().includes(needle))));
  const openCount = (g: string) => orders.filter((o) => (g === "all" || o.group === g) && isOpen(o)).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segments value={group} onChange={setGroup}
          options={[["all", `All · ${openCount("all")}`], ...groups.map((g): [string, string] => [g, `${GROUP_LABEL[g]} · ${openCount(g)}`])]} />
        <select className="inp !w-auto !h-9" value={show} onChange={(e) => setShow(e.target.value)} aria-label="Order status">
          <option value="open">Open orders</option>
          {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          <option value="all">Every status</option>
        </select>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="inp sm:!w-72 sm:ml-auto" placeholder="Search order number, city or SKU" aria-label="Search orders" />
      </div>

      {!shown.length ? (
        <div className="card px-5 py-8 text-center text-mut text-[13.5px]">No orders match.</div>
      ) : (
        <section className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="tbl min-w-[1020px]">
              <thead>
                <tr><th>Channel</th><th>Order</th><th>Buyer city</th><th className="!text-right">Value</th><th>Dispatch by</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {shown.map((o) => {
                  const busy = busyId === o.id;
                  const post = (step: string) => act(`/shop/orders/${o.id}/${step}`);
                  return (
                    <tr key={o.id} className={o.status === "cancelled" ? "opacity-60" : ""}>
                      <td>
                        <ChannelBadge kind={o.channelKind} label={o.channelLabel} />
                        <div className="text-[12px] text-mut mt-1 truncate max-w-[150px]">{o.channelName}</div>
                      </td>
                      <td>
                        <div className="font-mono text-[13px] font-medium">{o.externalId}</div>
                        <div className="text-[12px] text-mut truncate max-w-[300px]" title={o.lines.map((l) => `${l.qty} × ${l.title || l.sku}`).join(", ")}>
                          {o.lines.map((l) => `${l.qty} × ${l.itemName}${l.variant ? ` (${l.variant})` : ""}`).join(", ")} · {plural(o.pieces, "piece")}
                        </div>
                      </td>
                      <td>{o.buyerCity || <span className="text-dim">–</span>}</td>
                      <td className="text-right tabular-nums font-semibold">{inr(o.value)}</td>
                      <td>
                        <div className="tabular-nums whitespace-nowrap">{dateTime(o.dispatchBy)}</div>
                        {o.dispatchDue === "late" && <span className="pill pill-urg mt-1">Late</span>}
                        {o.dispatchDue === "today" && <span className="pill pill-att mt-1">Due today</span>}
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          <span className={`pill ${STATUS[o.status].pill}`}>{STATUS[o.status].label}</span>
                          {o.notOnShelf && <span className="pill pill-urg">Not on shelf</span>}
                          {o.returnCheck === "pending" && <span className="pill pill-att">Check return</span>}
                          {o.returnCheck === "restocked" && <span className="pill pill-ok">Back on shelf</span>}
                          {o.returnCheck === "discarded" && <span className="pill">Written off</span>}
                          {o.needsBill && <span className="pill" title="Website orders get a LayerOne bill (Billing)">Bill needed</span>}
                        </div>
                        {multiLocation && o.locationName && <div className="text-[12px] text-mut mt-1">Packed at {o.locationName}</div>}
                        {o.status === "cancelled" && o.cancelReason && <div className="text-[12px] text-mut mt-1 truncate max-w-[200px]" title={o.cancelReason}>{o.cancelReason}</div>}
                      </td>
                      <td>
                        {canEdit && (
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            {o.status === "to_pack" && <button className={`btn btn-sm ${o.notOnShelf ? "" : "btn-pri"}`} disabled={busy} onClick={() => post("pack")}>Pack from stock</button>}
                            {o.status === "packed" && <button className="btn btn-sm btn-pri" disabled={busy} onClick={() => post("ship")}>Handed to courier</button>}
                            {o.status === "shipped" && <button className="btn btn-sm btn-pri" disabled={busy} onClick={() => post("deliver")}>Delivered</button>}
                            {(o.status === "to_pack" || o.status === "packed") && <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => onOpen({ k: "cancel", order: o })}>Cancel</button>}
                            {(o.status === "shipped" || o.status === "delivered") && (
                              <button className="btn btn-sm btn-ghost" disabled={busy}
                                onClick={() => { if (confirm(`Mark ${o.externalId} as returned? The pieces go back on the shelf only after you check them.`)) post("return"); }}>Return</button>
                            )}
                            {o.returnCheck === "pending" && <button className="btn btn-sm btn-pri" disabled={busy} onClick={() => onOpen({ k: "returnCheck", order: o })}>Check return</button>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------- shelf stock ---------- */

/** The bar is full at twice the minimum, which is what a restock tops up to. */
function StockBar({ onShelf, minStock, low }: { onShelf: number; minStock: number; low: boolean }) {
  if (!minStock) return <span className="text-dim text-[12.5px]">No minimum set</span>;
  const pct = Math.min(100, (onShelf / (2 * minStock)) * 100);
  return (
    <div className="relative min-w-[120px]" title={`${num(onShelf)} on the shelf · minimum ${num(minStock)} · full at ${num(2 * minStock)}`}>
      <div className="bar"><i style={{ width: `${pct}%`, background: low ? "var(--urg)" : "var(--ok)" }} /></div>
      <span aria-hidden="true" className="absolute -top-[3px] left-1/2 w-px h-3 bg-mut" />
    </div>
  );
}

function RestockCell({ row, at, canEdit, busy, act }: { row: ShelfRow; at: ShelfLoc; canEdit: boolean; busy: boolean; act: Act }) {
  if (at.restock) {
    return at.restock.status === "planned"
      ? <span className="pill pill-pri">{num(at.restock.pieces)} on this week&rsquo;s plan</span>
      : <span className="pill pill-info">{num(at.restock.pieces)} requested</span>;
  }
  if (!at.low) return at.minStock ? <span className="pill pill-ok">Stocked</span> : <span className="text-dim">–</span>;
  if (!canEdit) return <span className="pill pill-urg">Low</span>;
  return (
    <button className="btn btn-sm btn-pri" disabled={busy} title={`Asks the weekly plan for ${num(at.restockPieces)} pieces, enough to reach twice the minimum`}
      onClick={() => act("/shop/shelf/restock", { itemId: row.itemId, variant: row.variant, locationId: at.locationId })}>
      Add restock to plan · {num(at.restockPieces)}
    </button>
  );
}

function ShelfPanel({ data, canEdit, busyId, act, onOpen }: { data: Overview; canEdit: boolean; busyId: string; act: Act; onOpen: (o: Open) => void }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | "low">("all");
  const multi = data.multiLocation;

  if (!data.shelf.length) {
    return (
      <Empty icon="layers" title="Nothing on the shelf yet"
        text="Online items are printed ahead and kept on the shelf. Link a SKU or add the pieces you have printed, then set a minimum to keep. Shelf stock is worked out from printed, packed, counted and returned pieces; it is never typed."
        action={canEdit && <button className="btn btn-pri mt-1" onClick={() => onOpen({ k: "shelf", action: "harvest" })}><Icon name="plus" size={16} />Add printed pieces</button>} />
    );
  }

  const needle = q.trim().toLowerCase();
  const lowCount = data.shelf.filter((r) => r.low).length;
  const shown = data.shelf.filter((r) => (show === "all" || r.low) && (!needle || r.label.toLowerCase().includes(needle)));
  const actions = (row: ShelfRow, at: ShelfLoc) => canEdit && (
    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
      <button className="btn btn-sm btn-ghost" onClick={() => onOpen({ k: "shelf", action: "harvest", row, at })}>Add printed</button>
      <button className="btn btn-sm btn-ghost" onClick={() => onOpen({ k: "shelf", action: "count", row, at })}>Count</button>
      <IconBtn icon="gear" label={`Minimum for ${row.label}`} onClick={() => onOpen({ k: "shelf", action: "minimum", row, at })} />
    </div>
  );
  const sellsOn = (row: ShelfRow) => row.channels.length
    ? <div className="flex flex-wrap gap-1">{row.channels.map((c) => <ChannelBadge key={c.id} kind={c.kind} label={c.label} title={c.accountName} />)}</div>
    : <span className="text-dim text-[12.5px]">No listing</span>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segments value={show} onChange={setShow} options={[["all", `All · ${data.shelf.length}`], ["low", `Below minimum · ${lowCount}`]]} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="inp sm:!w-72 sm:ml-auto" placeholder="Search item" aria-label="Search shelf stock" />
      </div>
      {!shown.length ? (
        <div className="card px-5 py-8 text-center text-mut text-[13.5px]">{show === "low" && !needle ? "Every item is at or above its minimum." : "No items match."}</div>
      ) : (
        <section className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="tbl min-w-[980px]">
              <thead>
                <tr><th>Item</th><th className="!text-right">On shelf</th><th className="!text-right">Minimum</th><th>Level</th><th>Sells on</th><th>Restock</th><th /></tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const single = !multi && row.locations.length === 1 ? row.locations[0] : null;
                  const name = (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold truncate">{row.label}</span>
                      {row.archived && <span className="pill">Archived</span>}
                      <IconBtn icon="clock" label={`Shelf log for ${row.label}`} onClick={() => onOpen({ k: "history", row })} />
                    </div>
                  );
                  if (single) {
                    return (
                      <tr key={row.key}>
                        <td>{name}</td>
                        <td className={`text-right tabular-nums font-semibold ${single.low ? "text-urgfg" : ""}`}>{num(single.onShelf)}</td>
                        <td className="text-right tabular-nums">{single.minStock ? num(single.minStock) : <span className="text-dim">–</span>}</td>
                        <td><StockBar {...single} /></td>
                        <td>{sellsOn(row)}</td>
                        <td><RestockCell row={row} at={single} canEdit={canEdit} busy={busyId === "/shop/shelf/restock"} act={act} /></td>
                        <td>{actions(row, single)}</td>
                      </tr>
                    );
                  }
                  return (
                    <Fragment key={row.key}>
                      <tr className="bg-s2/50">
                        <td>{name}</td>
                        <td className="text-right tabular-nums font-semibold">{num(row.onShelf)}</td>
                        <td className="text-right tabular-nums">{row.minStock ? num(row.minStock) : <span className="text-dim">–</span>}</td>
                        <td><span className="text-[12.5px] text-mut">{plural(row.locations.length, "location")}</span></td>
                        <td>{sellsOn(row)}</td>
                        <td />
                        <td>{canEdit && <div className="flex justify-end"><button className="btn btn-sm btn-ghost" onClick={() => onOpen({ k: "shelf", action: "harvest", row })}>Add at another location</button></div>}</td>
                      </tr>
                      {row.locations.map((at) => (
                        <tr key={at.locationId}>
                          <td><span className="pl-5 text-mut">{at.locationName}</span></td>
                          <td className={`text-right tabular-nums ${at.low ? "text-urgfg font-semibold" : ""}`}>{num(at.onShelf)}</td>
                          <td className="text-right tabular-nums">{at.minStock ? num(at.minStock) : <span className="text-dim">–</span>}</td>
                          <td><StockBar {...at} /></td>
                          <td />
                          <td><RestockCell row={row} at={at} canEdit={canEdit} busy={busyId === "/shop/shelf/restock"} act={act} /></td>
                          <td>{actions(row, at)}</td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------- listings ---------- */

function ListingsPanel({ data, canEdit, onOpen }: { data: Overview; canEdit: boolean; onOpen: (o: Open) => void }) {
  const [q, setQ] = useState("");
  const [channelId, setChannelId] = useState("all");

  if (!data.listings.length) {
    return (
      <Empty icon="layers" title="Link your SKUs to the catalog"
        text="Each marketplace SKU or website handle is linked once to a catalog item and variant, with how many pieces one unit takes. After that every order for it knows what to take off the shelf."
        action={canEdit && <button className="btn btn-pri mt-1" onClick={() => onOpen({ k: "listing" })}><Icon name="plus" size={16} />Link a SKU</button>} />
    );
  }
  const needle = q.trim().toLowerCase();
  const shown = data.listings
    .filter((l) => (channelId === "all" || l.channelId === channelId) && (!needle || [l.sku, l.title, l.itemName, l.variant].some((v) => v.toLowerCase().includes(needle))))
    .sort((a, b) => a.itemName.localeCompare(b.itemName) || a.variant.localeCompare(b.variant) || a.channelLabel.localeCompare(b.channelLabel));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segments value={channelId} onChange={setChannelId}
          options={[["all", `All · ${data.listings.length}`], ...data.channels.map((c): [string, string] => [c.id, `${c.label} · ${c.listings}`])]} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="inp sm:!w-72 sm:ml-auto" placeholder="Search SKU or item" aria-label="Search listings" />
      </div>
      {!shown.length ? (
        <div className="card px-5 py-8 text-center text-mut text-[13.5px]">No listings match.</div>
      ) : (
        <section className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="tbl min-w-[900px]">
              <thead>
                <tr><th>Catalog item</th><th>Channel</th><th>SKU / handle</th><th>Listing title</th><th className="!text-right">Pieces per unit</th><th className="!text-right">Price</th><th /></tr>
              </thead>
              <tbody>
                {shown.map((l, i) => {
                  const prev = shown[i - 1];
                  const first = !prev || prev.itemName !== l.itemName || prev.variant !== l.variant;
                  return (
                    <tr key={l.id} className={l.active ? "" : "opacity-55"}>
                      <td>{first && <span className="font-semibold">{l.itemName}{l.variant && <span className="text-mut font-normal"> · {l.variant}</span>}</span>}</td>
                      <td><div className="flex items-center gap-2"><ChannelBadge kind={l.channelKind} label={l.channelLabel} /><span className="text-[12px] text-mut truncate max-w-[140px]">{l.channelName}</span></div></td>
                      <td className="font-mono text-[13px]">{l.sku}{!l.active && <span className="pill ml-2 font-sans">Not live</span>}</td>
                      <td className="text-mut truncate max-w-[260px]">{l.title || "–"}</td>
                      <td className="text-right tabular-nums">{l.piecesPerUnit > 1 ? `Pack of ${l.piecesPerUnit}` : "1"}</td>
                      <td className="text-right tabular-nums">{l.price ? inr(l.price) : <span className="text-dim">–</span>}</td>
                      <td>{canEdit && <div className="flex justify-end"><IconBtn icon="gear" label={`Edit ${l.sku}`} onClick={() => onOpen({ k: "listing", listing: l })} /></div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------- channels ---------- */

function ChannelsPanel({ data, canEdit, busyId, act, onOpen }: { data: Overview; canEdit: boolean; busyId: string; act: Act; onOpen: (o: Open) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border border-line bg-s1 px-4 py-3 text-[13px] text-mut flex gap-2.5">
        <Icon name="shield" size={16} />
        <span>LayerOne is not connected to the Amazon, Flipkart, Shopify or WooCommerce APIs yet. Orders are entered by hand, the marketplace is not updated when you tap Handed to courier, and labels and marketplace invoices stay in the seller portal.</span>
      </div>
      <div className="grid sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
        {data.channels.map((c) => (
          <div key={c.id} className={`card p-4 flex flex-col gap-3 ${c.active ? "" : "opacity-60"}`}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <ChannelBadge kind={c.kind} label={c.label} />
                <div className="font-semibold mt-2 truncate">{c.accountName}</div>
              </div>
              {!c.active && <span className="pill">Switched off</span>}
            </div>
            <span className={`pill w-max ${channelStatus(c).pill}`}><span className="dot" />{channelStatus(c).label}</span>
            <div className="grid grid-cols-2 gap-2 text-[13px]">
              <div><div className="font-semibold tabular-nums">{num(c.listings)}</div><div className="text-[12px] text-mut">linked SKU{c.listings === 1 ? "" : "s"}</div></div>
              <div><div className="font-semibold tabular-nums">{num(c.openOrders)}</div><div className="text-[12px] text-mut">to pack or ship</div></div>
            </div>
            <div className="text-[12px] text-dim">{c.lastSyncAt ? `Last sync ${shortDate(c.lastSyncAt)}` : "Never synced: orders are typed in"}</div>
            {canEdit && (
              <div className="flex items-center gap-3 mt-auto pt-1 text-xs font-semibold">
                <button className="text-pri hover:underline" onClick={() => onOpen({ k: "listing", channelId: c.id })}>Link a SKU</button>
                <button className="text-mut hover:text-fg" onClick={() => onOpen({ k: "channel", channel: c })}>Rename</button>
                <button className="ml-auto text-mut hover:text-fg" disabled={busyId === c.id} onClick={() => act(`/shop/channels/${c.id}`, { active: !c.active })}>{c.active ? "Switch off" : "Switch on"}</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- page ---------- */

export default function OnlineOrdersView() {
  const { session } = useSession();
  const role = session.user.role;
  const enabled = session.tenant!.modules.includes("online_orders");
  // spec "Who can do what": owner, manager and packer edit; operator and accountant view
  const canEdit = role === "tenant_admin" || role === "manager" || role === "packer";

  const [tab, setTab] = useState<Tab>("orders");
  const [data, setData] = useState<Overview | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [open, setOpen] = useState<Open>(null);

  const load = useCallback(() => {
    const fail = (e: Error) => setError(e.message);
    api<Overview>("/shop").then(setData).catch(fail);
    api<Order[]>("/shop/orders").then(setOrders).catch(fail);
  }, []);
  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  const close = useCallback(() => setOpen(null), []);
  const done = () => { setOpen(null); setError(""); setNotice(""); load(); };
  /** One-tap actions: POST for order steps and restock, PATCH for a channel switch. */
  const act: Act = (path, body) => {
    const id = path.split("/")[3] ?? path;
    setBusyId(path.startsWith("/shop/shelf") ? path : id);
    setError("");
    setNotice("");
    api(path, { method: path.startsWith("/shop/channels/") ? "PATCH" : "POST", body: body ?? {} })
      .catch((e: Error) => setError(e.message))
      .finally(() => { setBusyId(""); load(); });
  };

  if (!enabled) {
    return (<><PageHeader title="Online orders" /><p className="p-8 text-mut">Online orders is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }

  const k = data?.kpis;
  const activeChannels = data?.channels.filter((c) => c.active) ?? [];
  const noCatalog = !!data && !data.items.length && !data.channels.length;
  const noChannels = !!data && !noCatalog && !data.channels.length;
  const ready = !!data && !noCatalog && !noChannels;
  const packed = orders?.filter((o) => o.status === "packed").length ?? 0;
  const lowRows = data?.shelf.filter((r) => r.low).length ?? 0;
  const tabs: [Tab, string, number?][] = [
    ["orders", "Orders", k?.toPack],
    ["shelf", "Shelf stock", k?.lowShelf],
    ["listings", "Listings"],
    ["channels", "Channels"],
  ];
  const primary = !canEdit || !ready ? null
    : tab === "shelf" ? <button className="btn btn-pri btn-sm" onClick={() => setOpen({ k: "shelf", action: "harvest" })}><Icon name="plus" size={15} />Add printed pieces</button>
    : tab === "listings" ? <button className="btn btn-pri btn-sm" onClick={() => setOpen({ k: "listing" })}><Icon name="plus" size={15} />Link a SKU</button>
    : tab === "channels" ? <button className="btn btn-pri btn-sm" onClick={() => setOpen({ k: "channel" })}><Icon name="plus" size={15} />Add channel</button>
    : <button className="btn btn-pri btn-sm" onClick={() => setOpen({ k: "order" })}><Icon name="plus" size={15} />Add order</button>;

  return (
    <>
      <PageHeader title="Online orders" sub={data && ready ? `${plural(activeChannels.length, "channel")} · ${plural(data.listings.filter((l) => l.active).length, "linked SKU")} · manual entry` : undefined}>
        {primary}
      </PageHeader>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        {error && (
          <div role="alert" className={`rounded-lg border px-3 py-2 text-[13px] flex items-start gap-2 ${error.startsWith("Not on shelf") ? "border-att/40 bg-att/10 text-attfg" : "border-urg/40 bg-urg/10 text-urgfg"}`}>
            <span className="flex-1">{error}</span>
            <button aria-label="Dismiss" onClick={() => setError("")}><Icon name="x" size={15} /></button>
          </div>
        )}
        {notice && (
          <div role="status" className="rounded-lg border border-info/40 bg-info/10 px-3 py-2 text-[13px] text-infofg flex items-start gap-2">
            <span className="flex-1">{notice}</span>
            <button aria-label="Dismiss" onClick={() => setNotice("")}><Icon name="x" size={15} /></button>
          </div>
        )}

        {!data ? (
          !error && (
            <div className="flex flex-col gap-4 animate-pulse" aria-busy="true">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-[10px] bg-s3" />)}</div>
              <div className="h-72 rounded-[10px] bg-s3" />
            </div>
          )
        ) : (
          <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              <Kpi icon="bag" label="To pack" value={num(k!.toPack)} hint={k!.toPack === 1 ? "order" : "orders"}>
                {packed ? `${plural(packed, "packed order")} waiting for the courier` : "Nothing waiting for the courier"}
              </Kpi>
              <Kpi icon="clock" label="Dispatch today" value={num(k!.dispatchToday)} tone={k!.dispatchToday ? "att" : "ok"} hint={k!.dispatchToday ? "not packed yet" : "all clear"}>
                Due today or already late
              </Kpi>
              <Kpi icon="layers" label="Low shelf stock" value={num(k!.lowShelf)} tone={k!.lowShelf ? "urg" : "ok"} hint={k!.lowShelf ? "need a restock" : "nothing to restock"}>
                {lowRows > k!.lowShelf ? `${plural(lowRows, "item")} below minimum, the rest already requested` : "Below minimum with no restock requested"}
              </Kpi>
              <Kpi icon="chart" label="Sold this week" value={inr(k!.soldThisWeek)}>
                Since Monday, without cancelled and returned orders
              </Kpi>
            </div>

            {noCatalog && (
              <Empty icon="users" title="Start with your item catalog"
                text="Online orders, listings and shelf stock all point at catalog items. Add the items you sell online (with their colour variants) under Clients & CRM, then come back to add your sales channels."
                action={<Link href="/app/crm" className="btn btn-pri mt-1">Open the item catalog<Icon name="arrow" size={16} /></Link>} />
            )}
            {noChannels && (
              <Empty icon="bag" title="Add your first sales channel"
                text="Amazon, Flipkart, your Shopify or WooCommerce shop, or any other place you sell. Marketplace APIs are not connected yet, so you add orders by hand; no password or API key is needed."
                action={canEdit
                  ? <button className="btn btn-pri mt-1" onClick={() => setOpen({ k: "channel" })}><Icon name="plus" size={16} />Add channel</button>
                  : <span className="text-[12.5px] text-dim">Ask your farm&rsquo;s owner, manager or packer to add one.</span>} />
            )}

            {ready && (
              <>
                <div role="tablist" className="flex gap-1 p-1 rounded-lg bg-s1 border border-line w-max max-w-full overflow-x-auto">
                  {tabs.map(([key, label, badge]) => (
                    <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                      className={`h-8 px-3.5 rounded-md text-[13px] font-medium whitespace-nowrap flex items-center gap-2 ${tab === key ? "bg-s3 text-fg" : "text-mut hover:text-fg"}`}>
                      {label}
                      {!!badge && <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-semibold grid place-items-center tabular-nums ${key === "shelf" ? "bg-urg/15 text-urgfg" : "bg-att/20 text-attfg"}`}>{badge}</span>}
                    </button>
                  ))}
                </div>

                {tab === "orders" && !data.listings.length && canEdit && (
                  <div className="rounded-lg border border-line bg-s1 px-4 py-3 text-[13px] text-mut flex flex-wrap items-center gap-3">
                    <span className="flex-1 min-w-[220px]">Before the first order, link each SKU to a catalog item so packing knows which pieces to take off the shelf.</span>
                    <button className="btn btn-sm" onClick={() => setOpen({ k: "listing" })}>Link a SKU</button>
                  </div>
                )}
                {tab === "orders" && <OrdersPanel orders={orders} canEdit={canEdit} multiLocation={data.multiLocation} busyId={busyId} act={act} onOpen={setOpen} />}
                {tab === "shelf" && <ShelfPanel data={data} canEdit={canEdit} busyId={busyId} act={act} onOpen={setOpen} />}
                {tab === "listings" && <ListingsPanel data={data} canEdit={canEdit} onOpen={setOpen} />}
                {tab === "channels" && <ChannelsPanel data={data} canEdit={canEdit} busyId={busyId} act={act} onOpen={setOpen} />}
              </>
            )}
          </>
        )}
      </main>

      {data && open?.k === "channel" && <ChannelModal kinds={data.channelKinds} channel={open.channel} onClose={close} onDone={done} />}
      {data && open?.k === "listing" && (
        data.items.length || open.listing
          ? <ListingModal listing={open.listing} channels={activeChannels} items={data.items} channelId={open.channelId} onClose={close} onDone={done} />
          : null
      )}
      {data && open?.k === "order" && (
        <OrderModal channels={activeChannels} listings={data.listings} onClose={close}
          onLinkSku={(channelId) => setOpen({ k: "listing", channelId })}
          onDone={(o) => {
            done();
            if (o.alreadyEntered) setNotice(`${o.channelLabel} order ${o.externalId} was already entered, so nothing was added or changed.`);
          }} />
      )}
      {open?.k === "cancel" && <CancelModal order={open.order} onClose={close} onDone={done} />}
      {data && open?.k === "returnCheck" && <ReturnCheckModal order={open.order} locations={data.locations} multiLocation={data.multiLocation} onClose={close} onDone={done} />}
      {data && open?.k === "shelf" && <ShelfModal action={open.action} row={open.row} at={open.at} items={data.items} locations={data.locations} multiLocation={data.multiLocation} onClose={close} onDone={done} />}
      {data && open?.k === "history" && <HistoryModal row={open.row} multiLocation={data.multiLocation} onClose={close} />}
    </>
  );
}
