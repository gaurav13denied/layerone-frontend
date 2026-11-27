"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Dialog, Field, ItemPicker, fmtDay, itemLabel, type ClientLite, type ItemLite, type LocationInfo } from "../orders/shared";

export interface DeliveryMeta { today: string; statuses: string[]; locations: LocationInfo[]; courierTracking: boolean }
export interface StockLine {
  orderLineId: string; orderId: string; orderRef: string; orderDate: string; dueDate: string;
  itemId: string; item: string; variant: string; qty: number;
}
export interface StockClient { clientId: string; client: string; pieces: number; lines: StockLine[] }
export interface StockLocation {
  id: string; name: string; city: string; courier: "shiprocket" | "local" | null; autoDelivered: boolean;
  deliveryDays: number | null; active: boolean; pieces: number; clients: StockClient[];
}
export interface Stock { total: number; multiLocation: boolean; locations: StockLocation[] }

interface Extra { key: number; itemId: string; variant: string; qty: string }

/** Log parcel: client and ships-from location, quantities pre-filled from that location's printed stock. */
export function LogParcelDialog({ meta, stock, clients, items, preset, onClose, onSaved }: {
  meta: DeliveryMeta; stock: Stock; clients: ClientLite[]; items: ItemLite[];
  preset?: { clientId: string; locationId: string }; onClose: () => void; onSaved: (parcel: { id: string; courier: string }) => void;
}) {
  const nextKey = useRef(1);
  const [clientId, setClientId] = useState(preset?.clientId ?? "");
  const [locationId, setLocationId] = useState(preset?.locationId ?? meta.locations[0]?.id ?? "");
  const [shippedOn, setShippedOn] = useState(meta.today);
  const [awb, setAwb] = useState("");
  const [note, setNote] = useState("");
  /** Typed quantities by order line; a line not in here ships its whole stock. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<Extra[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const location = meta.locations.find((l) => l.id === locationId);
  const courier = location?.courier === "shiprocket";
  const lines = stock.locations.find((l) => l.id === locationId)?.clients.find((c) => c.clientId === clientId)?.lines ?? [];
  const qtyOf = (l: StockLine) => typed[`${locationId}|${l.orderLineId}`] ?? String(l.qty);
  const setQty = (l: StockLine, v: string) => setTyped((t) => ({ ...t, [`${locationId}|${l.orderLineId}`]: v }));
  const pickable = items.filter((i) => i.active && (!i.clientId || i.clientId === clientId));
  const total = lines.reduce((s, l) => s + (Number(qtyOf(l)) || 0), 0) + extras.reduce((s, x) => s + (Number(x.qty) || 0), 0);
  const patchExtra = (key: number, p: Partial<Extra>) => setExtras((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
  // Clients with stock at this location first: they are the ones waiting to ship.
  const withStock = new Set(stock.locations.find((l) => l.id === locationId)?.clients.map((c) => c.clientId));
  const sortedClients = clients.filter((c) => c.active).sort((a, b) => Number(withStock.has(b.id)) - Number(withStock.has(a.id)) || a.name.localeCompare(b.name));

  function problem(): string {
    if (!clientId) return "Pick the client.";
    if (!location) return "Pick where the parcel ships from.";
    if (courier && !awb.trim()) return "Paste the AWB (tracking number) from Shiprocket.";
    for (const l of lines) {
      const n = Number(qtyOf(l) || 0);
      if (!Number.isInteger(n) || n < 0) return `${itemLabel(l.item, l.variant)}: enter a whole number.`;
      if (n > l.qty) return `${itemLabel(l.item, l.variant)}: only ${l.qty} printed ${l.qty === 1 ? "piece is" : "pieces are"} in stock. Add the rest as extra pieces.`;
    }
    for (const x of extras) {
      const item = items.find((i) => i.id === x.itemId);
      if (!item) return "Extra pieces: pick an item from the catalog.";
      if (item.variants.length && !x.variant) return `Extra pieces: pick a variant for ${item.name}.`;
      if (!(Number(x.qty) >= 1) || !Number.isInteger(Number(x.qty))) return `Extra pieces: enter a quantity for ${item.name}.`;
    }
    if (total < 1) return "A parcel needs at least one piece.";
    return "";
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = problem();
    setError(p);
    if (p) return;
    setBusy(true);
    try {
      const saved = await api<{ id: string; courier: string }>("/parcels", {
        method: "POST",
        body: {
          clientId, locationId, shippedOn, note: note.trim(), ...(courier ? { awb: awb.trim() } : {}),
          lines: [
            ...lines.filter((l) => Number(qtyOf(l)) > 0).map((l) => ({ orderLineId: l.orderLineId, qty: Number(qtyOf(l)) })),
            ...extras.map((x) => ({ itemId: x.itemId, variant: x.variant, qty: Number(x.qty), extra: true })),
          ],
        },
      });
      onSaved(saved);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Log parcel" sub="Quantities come from printed stock. You cannot ship more than was printed, except as extra pieces." onClose={onClose} size="md"
      footer={<>
        <span className="text-[13px] text-mut tabular-nums">{total.toLocaleString("en-IN")} {total === 1 ? "piece" : "pieces"}</span>
        <button type="button" className="btn btn-ghost ml-auto" onClick={onClose}>Cancel</button>
        <button className="btn btn-pri" form="log-parcel" disabled={busy}>{busy ? "Saving…" : "Log parcel"}</button>
      </>}
    >
      <form id="log-parcel" onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Client" className={meta.locations.length > 1 ? "" : "col-span-2"}>
            <select className="inp" value={clientId} onChange={(e) => { setClientId(e.target.value); setExtras([]); }} required autoFocus={!preset}>
              <option value="" disabled>Pick a client</option>
              {sortedClients.map((c) => <option key={c.id} value={c.id}>{c.name}{withStock.has(c.id) ? " · stock ready" : ""}</option>)}
            </select>
          </Field>
          {meta.locations.length > 1 && (
            <Field label="Ships from">
              <select className="inp" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                {meta.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Shipped on">
            <input type="date" className="inp" value={shippedOn} max={meta.today} onChange={(e) => setShippedOn(e.target.value)} required />
          </Field>
          {courier ? (
            <Field label="AWB (tracking number)">
              <input className="inp font-mono" value={awb} maxLength={60} onChange={(e) => setAwb(e.target.value)} placeholder="Paste from Shiprocket" />
            </Field>
          ) : (
            <div className="self-end text-[12.5px] text-mut pb-2">
              {location?.autoDelivered ? "Local delivery: counts as delivered when logged." : "Local delivery: mark it delivered when it arrives."}
            </div>
          )}
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold text-[14px]">Printed stock for this client</h3>
          {!clientId ? (
            <p className="text-[13px] text-mut rounded-lg border border-dashed border-line px-4 py-5 text-center">Pick a client to see what is ready to ship.</p>
          ) : lines.length === 0 ? (
            <p className="text-[13px] text-mut rounded-lg border border-dashed border-line px-4 py-5 text-center">
              No printed pieces are waiting for this client{meta.locations.length > 1 && location ? ` at ${location.name}` : ""}. Record printed pieces on the order first, or add extra pieces below.
            </p>
          ) : (
            <ul className="rounded-lg border border-line divide-y divide-line">
              {lines.map((l) => (
                <li key={l.orderLineId} className="flex items-center gap-3 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium truncate">{itemLabel(l.item, l.variant)}</div>
                    <div className="text-[12px] text-mut">Order {l.orderRef} · due {fmtDay(l.dueDate, meta.today)} · {l.qty} in stock</div>
                  </div>
                  <input className="inp !w-24 tabular-nums text-right" type="number" min={0} max={l.qty} step={1} inputMode="numeric"
                    aria-label={`Pieces of ${itemLabel(l.item, l.variant)}`} value={qtyOf(l)} onChange={(e) => setQty(l, e.target.value)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {clientId && (
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-[14px] flex-1">Extra pieces <span className="font-normal text-mut">· not on an open order</span></h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExtras((xs) => [...xs, { key: nextKey.current++, itemId: "", variant: "", qty: "" }])}>
                <Icon name="plus" size={15} />Add extra
              </button>
            </div>
            {extras.map((x) => {
              const item = items.find((i) => i.id === x.itemId);
              return (
                <div key={x.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_80px_32px] gap-2 items-start">
                  <ItemPicker items={pickable} value={x.itemId} onPick={(it) => patchExtra(x.key, { itemId: it?.id ?? "", variant: it && it.variants.length === 1 ? it.variants[0] : "" })} />
                  <select className="inp" aria-label="Variant" value={x.variant} disabled={!item?.variants.length} onChange={(e) => patchExtra(x.key, { variant: e.target.value })}>
                    <option value="">{item ? (item.variants.length ? "Variant" : "No variants") : "–"}</option>
                    {item?.variants.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  <input className="inp tabular-nums" type="number" min={1} step={1} inputMode="numeric" placeholder="Qty" aria-label="Extra quantity" value={x.qty} onChange={(e) => patchExtra(x.key, { qty: e.target.value })} />
                  <button type="button" aria-label="Remove extra" className="grid place-items-center w-8 h-9 rounded-lg text-mut hover:bg-s2 hover:text-urgfg" onClick={() => setExtras((xs) => xs.filter((y) => y.key !== x.key))}>
                    <Icon name="x" size={16} />
                  </button>
                </div>
              );
            })}
          </section>
        )}

        <Field label="Note"><input className="inp" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 2 boxes, handed to Porter" /></Field>
        <Banner text={error} />
      </form>
    </Dialog>
  );
}
