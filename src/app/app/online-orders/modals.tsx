"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api, inr } from "@/lib/api";
import {
  ChannelBadge, ErrorBox, Field, MOVE_LABEL, dateTime, localInput, num, useSave,
  type CatalogItem, type Channel, type Listing, type Loc, type Move, type Order, type Overview, type ShelfLoc, type ShelfRow,
} from "./ui";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/* ---------- channel ---------- */

export function ChannelModal({ kinds, channel, onClose, onDone }: {
  kinds: Overview["channelKinds"]; channel?: Channel; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  const [kind, setKind] = useState(channel?.kind ?? kinds[0]?.key ?? "amazon");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const accountName = str(new FormData(e.currentTarget), "accountName");
    save(() => channel
      ? api(`/shop/channels/${channel.id}`, { method: "PATCH", body: { accountName } })
      : api("/shop/channels", { method: "POST", body: { kind, accountName } }));
  };
  return (
    <Modal title={channel ? "Rename channel" : "Add a sales channel"} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {!channel && (
          <div className="flex flex-col gap-1.5">
            <span className="lbl">Where do you sell?</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {kinds.map((k) => (
                <button type="button" key={k.key} onClick={() => setKind(k.key)} aria-pressed={kind === k.key}
                  className={`text-left rounded-lg border px-3 py-2.5 text-[13.5px] font-semibold transition-colors ${kind === k.key ? "border-pri bg-pri/10" : "border-line hover:border-pri/40"}`}>
                  {k.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Account name" hint="Your own name for it, e.g. the seller account or the shop's web address.">
          <input name="accountName" required minLength={2} maxLength={80} defaultValue={channel?.accountName} className="inp" placeholder="e.g. Main seller account" autoFocus />
        </Field>
        <div className="rounded-lg border border-line bg-s2/60 px-3.5 py-3 text-[12.5px] text-mut flex gap-2.5">
          <Icon name="shield" size={16} />
          <span>LayerOne is not connected to marketplace APIs yet, so orders for this channel are typed in by hand. No password or API key is asked for or stored.</span>
        </div>
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : channel ? "Save" : "Add channel"}</button>
      </form>
    </Modal>
  );
}

/* ---------- item + variant picker ---------- */

function ItemPicker({ items, itemId, variant, onChange }: {
  items: CatalogItem[]; itemId: string; variant: string; onChange: (itemId: string, variant: string) => void;
}) {
  const item = items.find((i) => i.id === itemId);
  return (
    <div className="grid grid-cols-[1fr_auto] gap-3">
      <Field label="Catalog item">
        <select className="inp" required value={itemId} onChange={(e) => {
          const next = items.find((i) => i.id === e.target.value);
          onChange(e.target.value, next?.variants[0] ?? "");
        }}>
          <option value="">Pick an item…</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </Field>
      {item && item.variants.length > 0 && (
        <Field label="Variant">
          <select className="inp !w-36" value={variant} onChange={(e) => onChange(itemId, e.target.value)}>
            {item.variants.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </Field>
      )}
    </div>
  );
}

/* ---------- listing ---------- */

export function ListingModal({ listing, channels, items, channelId, onClose, onDone }: {
  listing?: Listing; channels: Channel[]; items: CatalogItem[]; channelId?: string; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  // an archived catalog item stays selectable on its own listing
  const options = listing && !items.some((i) => i.id === listing.itemId)
    ? [...items, { id: listing.itemId, name: `${listing.itemName} (archived)`, variants: listing.variant ? [listing.variant] : [] }]
    : items;
  const [itemId, setItemId] = useState(listing?.itemId ?? "");
  const [variant, setVariant] = useState(listing?.variant ?? "");
  const [active, setActive] = useState(listing?.active ?? true);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      sku: str(f, "sku"), title: str(f, "title"), itemId, variant,
      piecesPerUnit: Math.round(Number(f.get("piecesPerUnit")) || 1), price: Number(f.get("price")) || 0,
    };
    save(() => listing
      ? api(`/shop/listings/${listing.id}`, { method: "PATCH", body: { ...body, active } })
      : api("/shop/listings", { method: "POST", body: { ...body, channelId: str(f, "channelId") } }));
  };
  return (
    <Modal title={listing ? "Edit listing" : "Link a SKU to the catalog"} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Channel">
            {listing ? (
              <div className="inp flex items-center gap-2 !bg-s2"><ChannelBadge kind={listing.channelKind} label={listing.channelLabel} /><span className="truncate text-[13px] text-mut">{listing.channelName}</span></div>
            ) : (
              <select name="channelId" className="inp" required defaultValue={channelId ?? channels[0]?.id}>
                {channels.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.accountName}</option>)}
              </select>
            )}
          </Field>
          <Field label="SKU or handle">
            <input name="sku" required maxLength={80} defaultValue={listing?.sku} className="inp font-mono" placeholder="DRG-BLK-2" autoComplete="off" />
          </Field>
        </div>
        <Field label="Listing title (optional)">
          <input name="title" maxLength={200} defaultValue={listing?.title} className="inp" placeholder="As it shows on the marketplace" />
        </Field>
        <ItemPicker items={options} itemId={itemId} variant={variant} onChange={(i, v) => { setItemId(i); setVariant(v); }} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pieces per unit sold" hint="A pack of 2 takes 2 pieces off the shelf.">
            <input name="piecesPerUnit" type="number" min={1} max={1000} step={1} required defaultValue={listing?.piecesPerUnit ?? 1} className="inp tabular-nums" />
          </Field>
          <Field label="Selling price (₹)">
            <input name="price" type="number" min={0} step="0.01" defaultValue={listing?.price ?? ""} className="inp tabular-nums" placeholder="0" />
          </Field>
        </div>
        {listing && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-pri w-4 h-4" />Listing is live (untick when it is no longer sold)
          </label>
        )}
        {!itemId && <p className="text-[12.5px] text-mut">A SKU cannot be saved until it is linked to a catalog item. The link is made once and used for every order after.</p>}
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy || !itemId}>{busy ? "Saving…" : listing ? "Save" : "Link SKU"}</button>
      </form>
    </Modal>
  );
}

/* ---------- add an order by hand ---------- */

interface DraftLine { listingId: string; qty: string; price: string }

export function OrderModal({ channels, listings, onClose, onDone, onLinkSku }: {
  channels: Channel[]; listings: Listing[]; onClose: () => void; onDone: (o: Order) => void; onLinkSku: (channelId: string) => void;
}) {
  const { busy, error, save } = useSave<Order>(onDone);
  const live = (channelId: string) => listings.filter((l) => l.channelId === channelId && l.active);
  const firstLine = (channelId: string): DraftLine[] => {
    const l = live(channelId)[0];
    return l ? [{ listingId: l.id, qty: "1", price: String(l.price) }] : [];
  };
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [lines, setLines] = useState<DraftLine[]>(() => firstLine(channels[0]?.id ?? ""));
  const [times] = useState(() => ({ orderedAt: localInput(), dispatchBy: localInput(24) }));
  const options = live(channelId);
  const channel = channels.find((c) => c.id === channelId);
  const setLine = (i: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const unused = options.filter((o) => !lines.some((l) => l.listingId === o.id));
  const total = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  const pieces = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (options.find((o) => o.id === l.listingId)?.piecesPerUnit ?? 1), 0);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    save(() => api<Order>("/shop/orders", {
      method: "POST",
      body: {
        channelId, externalId: str(f, "externalId"), buyerCity: str(f, "buyerCity"),
        orderedAt: new Date(str(f, "orderedAt")).toISOString(), dispatchBy: new Date(str(f, "dispatchBy")).toISOString(),
        lines: lines.map((l) => ({ listingId: l.listingId, qty: Math.round(Number(l.qty)), price: Number(l.price) || 0 })),
      },
    }));
  };

  return (
    <Modal title="Add an online order" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Channel">
            <select className="inp" value={channelId} onChange={(e) => { setChannelId(e.target.value); setLines(firstLine(e.target.value)); }}>
              {channels.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.accountName}</option>)}
            </select>
          </Field>
          <Field label={`${channel?.label ?? "Marketplace"} order number`}>
            <input name="externalId" required maxLength={80} className="inp font-mono" placeholder="408-2291-7731" autoComplete="off" autoFocus />
          </Field>
          <Field label="Ordered at"><input name="orderedAt" type="datetime-local" required defaultValue={times.orderedAt} className="inp" /></Field>
          <Field label="Dispatch by"><input name="dispatchBy" type="datetime-local" required defaultValue={times.dispatchBy} className="inp" /></Field>
        </div>
        <Field label="Buyer city"><input name="buyerCity" maxLength={80} className="inp" placeholder="e.g. Pune" /></Field>

        {!options.length ? (
          <div className="rounded-lg border border-att/40 bg-att/10 px-3.5 py-3 text-[13px] text-attfg flex flex-col gap-2 items-start">
            <span>No SKU is linked for this channel yet. Link the SKU to a catalog item first, so packing knows which pieces to take off the shelf.</span>
            <button type="button" className="btn btn-sm" onClick={() => onLinkSku(channelId)}>Link a SKU</button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-[1fr_64px_88px_28px] gap-2 lbl"><span>Listing</span><span>Qty</span><span>Price (₹)</span><span /></div>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_64px_88px_28px] gap-2 items-center">
                <select className="inp" value={l.listingId} aria-label={`Line ${i + 1} listing`}
                  onChange={(e) => setLine(i, { listingId: e.target.value, price: String(options.find((o) => o.id === e.target.value)?.price ?? 0) })}>
                  {options.filter((o) => o.id === l.listingId || !lines.some((x) => x.listingId === o.id)).map((o) => (
                    <option key={o.id} value={o.id}>{o.sku} · {o.itemName}{o.variant ? ` (${o.variant})` : ""}{o.piecesPerUnit > 1 ? ` · pack of ${o.piecesPerUnit}` : ""}</option>
                  ))}
                </select>
                <input className="inp tabular-nums !px-2" type="number" min={1} step={1} required value={l.qty} aria-label={`Line ${i + 1} quantity`} onChange={(e) => setLine(i, { qty: e.target.value })} />
                <input className="inp tabular-nums !px-2" type="number" min={0} step="0.01" required value={l.price} aria-label={`Line ${i + 1} price`} onChange={(e) => setLine(i, { price: e.target.value })} />
                <button type="button" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                  className="grid place-items-center w-7 h-7 rounded-md text-mut hover:bg-s2 hover:text-urgfg disabled:opacity-30"><Icon name="x" size={15} /></button>
              </div>
            ))}
            <div className="flex items-center gap-3 pt-1">
              {unused.length > 0 && (
                <button type="button" className="text-[12.5px] font-medium text-pri hover:underline inline-flex items-center gap-1"
                  onClick={() => setLines((ls) => [...ls, { listingId: unused[0].id, qty: "1", price: String(unused[0].price) }])}><Icon name="plus" size={13} />Add line</button>
              )}
              <span className="ml-auto text-[13px] text-mut tabular-nums">{num(pieces)} piece{pieces === 1 ? "" : "s"} off the shelf · <b className="text-fg">{inr(total)}</b></span>
            </div>
          </div>
        )}
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy || !lines.length}>{busy ? "Adding…" : "Add order"}</button>
      </form>
    </Modal>
  );
}

/* ---------- cancel, return check ---------- */

function OrderHead({ order }: { order: Order }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-s2/60 px-3.5 py-2.5">
      <ChannelBadge kind={order.channelKind} label={order.channelLabel} />
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[13px] font-medium truncate">{order.externalId}</div>
        <div className="text-[12px] text-mut truncate">{order.lines.map((l) => `${l.qty} × ${l.sku}`).join(", ")}</div>
      </div>
      <div className="text-right">
        <div className="font-semibold tabular-nums">{inr(order.value)}</div>
        <div className="text-[11.5px] text-mut tabular-nums">{num(order.pieces)} pc</div>
      </div>
    </div>
  );
}

export function CancelModal({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: () => void }) {
  const { busy, error, save } = useSave(onDone);
  return (
    <Modal title="Cancel order" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        const reason = str(new FormData(e.currentTarget), "reason");
        save(() => api(`/shop/orders/${order.id}/cancel`, { method: "POST", body: { reason } }));
      }}>
        <OrderHead order={order} />
        <Field label="Reason" hint={order.status === "packed" ? `The ${num(order.pieces)} packed piece${order.pieces === 1 ? "" : "s"} go back on the shelf.` : "The order is kept in the list as cancelled."}>
          <input name="reason" required minLength={2} maxLength={300} className="inp" placeholder="e.g. Buyer cancelled on Amazon" autoFocus />
        </Field>
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Cancelling…" : "Cancel this order"}</button>
      </form>
    </Modal>
  );
}

export function ReturnCheckModal({ order, locations, multiLocation, onClose, onDone }: {
  order: Order; locations: Loc[]; multiLocation: boolean; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  const [locationId, setLocationId] = useState(order.locationId ?? "");
  const check = (result: "restock" | "discard") =>
    save(() => api(`/shop/orders/${order.id}/return-check`, { method: "POST", body: { result, ...(result === "restock" && locationId ? { locationId } : {}) } }));
  return (
    <Modal title="Check the return" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <OrderHead order={order} />
        <p className="text-[13.5px] text-mut">Look at the returned piece{order.pieces === 1 ? "" : "s"} before deciding. Nothing has been added to shelf stock yet.</p>
        {multiLocation && (
          <Field label="Put back on the shelf at">
            <select className="inp" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {locations.filter((l) => l.active).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        )}
        <ErrorBox text={error} />
        <div className="grid grid-cols-2 gap-3">
          <button className="btn" disabled={busy} onClick={() => check("discard")}>Damaged: write off</button>
          <button className="btn btn-pri" disabled={busy} onClick={() => check("restock")}>Good: back on shelf (+{num(order.pieces)})</button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- shelf: printed pieces, count, minimum ---------- */

export type ShelfAction = "harvest" | "count" | "minimum";
const SHELF_COPY: Record<ShelfAction, { title: string; field: string; hint: string; button: string; path: string }> = {
  harvest: { title: "Add pieces printed for the shelf", field: "Good pieces printed", hint: "Only good pieces. They are added to shelf stock.", button: "Add to shelf", path: "/shop/shelf/harvest" },
  count: { title: "Count adjust", field: "Pieces counted on the shelf", hint: "Type what is really there. The difference is recorded as a count adjustment.", button: "Save count", path: "/shop/shelf/count" },
  minimum: { title: "Minimum to keep", field: "Minimum pieces on the shelf", hint: "Below this the item shows as low and can be restocked to twice the minimum.", button: "Save minimum", path: "/shop/shelf/minimum" },
};

export function ShelfModal({ action, row, at, items, locations, multiLocation, onClose, onDone }: {
  action: ShelfAction; row?: ShelfRow; at?: ShelfLoc; items: CatalogItem[]; locations: Loc[]; multiLocation: boolean; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  const copy = SHELF_COPY[action];
  const activeLocs = locations.filter((l) => l.active);
  const [itemId, setItemId] = useState(row?.itemId ?? "");
  const [variant, setVariant] = useState(row?.variant ?? "");
  const [locationId, setLocationId] = useState(at?.locationId ?? activeLocs.find((l) => l.isDefault)?.id ?? activeLocs[0]?.id ?? "");
  const [value, setValue] = useState(action === "minimum" && at ? String(at.minStock) : "");
  const here = row?.locations.find((l) => l.locationId === locationId);
  const n = Math.round(Number(value));
  const diff = action === "count" && here && value !== "" ? n - here.onShelf : null;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const note = str(new FormData(e.currentTarget), "note");
    const key = { itemId, variant, locationId };
    save(() => api(copy.path, {
      method: "POST",
      body: action === "harvest" ? { ...key, pieces: n, note } : action === "count" ? { ...key, counted: n, note } : { ...key, minStock: n },
    }));
  };

  return (
    <Modal title={copy.title} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {row ? (
          <div className="flex items-center gap-3 rounded-lg border border-line bg-s2/60 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[13.5px] truncate">{row.label}</div>
              <div className="text-[12px] text-mut">{multiLocation ? here?.locationName ?? "Not kept here yet" : "Shelf stock"} · minimum {num(here?.minStock ?? 0)}</div>
            </div>
            <div className="text-right"><div className="font-semibold tabular-nums">{num(here?.onShelf ?? 0)}</div><div className="text-[11.5px] text-mut">on shelf</div></div>
          </div>
        ) : (
          <ItemPicker items={items} itemId={itemId} variant={variant} onChange={(i, v) => { setItemId(i); setVariant(v); }} />
        )}
        {multiLocation && (
          <Field label="Location">
            <select className="inp" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {activeLocs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        )}
        <Field label={copy.field} hint={copy.hint}>
          <input type="number" min={action === "harvest" ? 1 : 0} step={1} required value={value} onChange={(e) => setValue(e.target.value)} className="inp tabular-nums" autoFocus />
        </Field>
        {diff !== null && (
          <p className={`text-[13px] tabular-nums ${diff === 0 ? "text-okfg" : "text-attfg"}`}>
            {diff === 0 ? "Matches the computed stock. Nothing changes." : `${diff > 0 ? "+" : "−"}${num(Math.abs(diff))} against the computed ${num(here!.onShelf)}.`}
          </p>
        )}
        {action !== "minimum" && (
          <Field label="Note (optional)"><input name="note" maxLength={300} className="inp" placeholder={action === "count" ? "e.g. two chipped" : "e.g. plate 3, Tuesday"} /></Field>
        )}
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy || !itemId || value === ""}>{busy ? "Saving…" : copy.button}</button>
      </form>
    </Modal>
  );
}

/* ---------- shelf move history ---------- */

export function HistoryModal({ row, multiLocation, onClose }: { row: ShelfRow; multiLocation: boolean; onClose: () => void }) {
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Move[]>(`/shop/shelf/moves?itemId=${row.itemId}&variant=${encodeURIComponent(row.variant)}`).then(setMoves).catch((e) => setError(e.message));
  }, [row.itemId, row.variant]);
  return (
    <Modal title={`Shelf log · ${row.label}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-mut">On shelf is the sum of these moves: <b className="text-fg tabular-nums">{num(row.onShelf)}</b></p>
        <ErrorBox text={error} />
        {!moves && !error && <div className="h-32 rounded-lg bg-s3 animate-pulse" />}
        {moves && !moves.length && <p className="text-[13.5px] text-mut py-6 text-center">No shelf moves yet.</p>}
        {moves && moves.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {moves.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <span className={`pill ${MOVE_LABEL[m.type].pill}`}>{m.qty > 0 && m.type === "pack" ? "Unpacked" : MOVE_LABEL[m.type].label}</span>
                <div className="min-w-0 flex-1 text-[12.5px] text-mut truncate">
                  {dateTime(m.at)}{multiLocation && m.locationName ? ` · ${m.locationName}` : ""}{m.byName ? ` · ${m.byName}` : ""}{m.note ? ` · ${m.note}` : ""}
                </div>
                <span className={`font-semibold tabular-nums ${m.qty < 0 ? "text-mut" : "text-okfg"}`}>{m.qty > 0 ? "+" : "−"}{num(Math.abs(m.qty))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
