"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Dialog, ItemPicker, itemLabel, type ItemLite } from "./shared";

/** An order line as the order detail returns it, with the limits the server enforces. */
export interface EditableLine {
  id: string; itemId: string; item: string; variant: string; qty: number; packOf: number; note: string;
  ordered: number; printed: number; sent: number; harvestRecords: number; minPieces: number; locked: boolean;
}
interface Draft { key: string; was: EditableLine | null; itemId: string; variant: string; qty: string; packOf: string; note: string }

const fromLine = (l: EditableLine): Draft => ({ key: l.id, was: l, itemId: l.itemId, variant: l.variant, qty: String(l.qty), packOf: String(l.packOf), note: l.note });
const whole = (v: string) => Number.isInteger(Number(v)) && Number(v) >= 1;
const piecesOf = (d: Draft) => (Number(d.qty) || 0) * (Number(d.packOf) || 0);
const COLS = "md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_84px_84px_minmax(0,1.6fr)_32px]";

/** Why a line cannot be saved as it stands; '' when it can. */
function lineProblem(d: Draft, items: ItemLite[]) {
  const item = items.find((i) => i.id === d.itemId);
  const same = d.was && d.was.itemId === d.itemId && d.was.variant === d.variant;
  if (!same) {
    if (!item) return "Pick an item from the catalog.";
    if (item.variants.length && !item.variants.includes(d.variant)) return `Pick a variant for ${item.name}.`;
  }
  if (!whole(d.qty)) return "Enter a whole quantity.";
  if (!whole(d.packOf)) return "Pack of must be 1 or more.";
  const w = d.was;
  const pieces = piecesOf(d);
  if (w && pieces < w.ordered) {
    if (pieces < w.sent) return `${w.sent} pieces are already in parcels, so this line needs at least ${w.sent} pieces.`;
    if (pieces < w.printed) return `${w.printed} good pieces are confirmed from harvests, so this line needs at least ${w.printed}. Undo a harvest recorded by mistake, or short-close the order if the client takes fewer.`;
  }
  return "";
}

/** "Edit items": add, change and remove the lines of an order. Each line shows what limits it. */
export function EditItemsDialog({ order, items, onClose, onSaved }: {
  order: { id: string; ref: string; clientId: string; lines: EditableLine[] }; items: ItemLite[];
  onClose: () => void; onSaved: (notice: string) => void;
}) {
  const nextKey = useRef(1);
  const [lines, setLines] = useState<Draft[]>(() => order.lines.map(fromLine));
  const [removed, setRemoved] = useState<EditableLine[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Active shared items plus this client's own models.
  const catalog = items.filter((i) => i.active && (!i.clientId || i.clientId === order.clientId));
  const pieces = lines.reduce((s, l) => s + piecesOf(l), 0);
  const before = order.lines.reduce((s, l) => s + l.ordered, 0);

  const patch = (key: string, p: Partial<Draft>) => { setError(""); setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l))); };
  const add = () => setLines((ls) => [...ls, { key: `new-${nextKey.current++}`, was: null, itemId: "", variant: "", qty: "", packOf: "1", note: "" }]);
  const remove = (d: Draft) => {
    setError("");
    setLines((ls) => ls.filter((x) => x.key !== d.key));
    if (d.was) setRemoved((r) => [...r, d.was!]);
  };
  const putBack = (l: EditableLine) => {
    setRemoved((r) => r.filter((x) => x.id !== l.id));
    setLines((ls) => [...ls, fromLine(l)]);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const bad = lines.findIndex((l) => lineProblem(l, items));
    if (bad >= 0) return setError(`Line ${bad + 1}: ${lineProblem(lines[bad], items)}`);
    if (!lines.length) return setError("An order needs at least one item. To drop the whole order, cancel it.");
    setBusy(true);
    setError("");
    try {
      const saved = await api<{ onPlan: boolean; status: string }>(`/orders/${order.id}`, {
        method: "PATCH",
        body: {
          lines: lines.map((l) => ({
            ...(l.was ? { id: l.was.id } : {}),
            itemId: l.itemId,
            variant: l.variant,
            qty: Number(l.qty),
            packOf: Number(l.packOf),
            note: l.note.trim(),
          })),
        },
      });
      onSaved(saved.onPlan ? "Items saved. This order is on the published weekly plan: re-plan the week under Weekly plan so it picks up the changes." : "");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={`Edit items · order ${order.ref}`} sub="Limits come from harvests and parcels already recorded." onClose={onClose} size="lg"
      footer={<>
        <span className="text-[13px] text-mut tabular-nums">
          {lines.length} {lines.length === 1 ? "line" : "lines"} · {pieces.toLocaleString("en-IN")} pieces{pieces !== before && ` (was ${before.toLocaleString("en-IN")})`}
        </span>
        <button type="button" className="btn btn-ghost ml-auto" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn btn-pri" form="edit-items" disabled={busy}>{busy ? "Saving…" : "Save items"}</button>
      </>}
    >
      <form id="edit-items" onSubmit={submit} className="flex flex-col gap-3">
        <div className="rounded-lg border border-line">
          <div className={`hidden md:grid ${COLS} gap-2 px-3 py-2 bg-s2 border-b border-line rounded-t-lg text-[11px] font-semibold uppercase tracking-wide text-mut`}>
            <span>Item</span><span>Variant</span><span>Qty</span><span title="Pieces per unit: 2 for pairs">Pack of</span><span>Note</span><span />
          </div>
          <ul className="divide-y divide-line">
            {lines.length === 0 && <li className="px-3 py-5 text-center text-[13px] text-mut">No items left. Add one, or close this without saving.</li>}
            {lines.map((l, i) => {
              const locked = !!l.was?.locked;
              const item = items.find((x) => x.id === l.itemId);
              // The line's own item stays pickable even if it has since been hidden in the catalog.
              const pickable = item && !catalog.includes(item) ? [item, ...catalog] : catalog;
              const variants = item?.variants ?? [];
              // ...and so does a variant that has since left the catalog.
              const options = l.was && l.was.itemId === l.itemId && l.was.variant && !variants.includes(l.was.variant) ? [l.was.variant, ...variants] : variants;
              const problem = l.itemId || l.qty ? lineProblem(l, items) : "";
              const total = piecesOf(l);
              return (
                <li key={l.key} className="px-3 py-2.5">
                  <div className={`grid grid-cols-2 ${COLS} gap-2 items-start`}>
                    <div className="col-span-2 md:col-span-1 min-w-0">
                      {locked ? (
                        <div className="inp flex items-center !bg-s2 text-mut truncate" title="Pieces are recorded on this line, so the item cannot change">{l.was!.item}</div>
                      ) : (
                        <ItemPicker items={pickable} value={l.itemId} onPick={(it) => patch(l.key, { itemId: it?.id ?? "", variant: it && it.variants.length === 1 ? it.variants[0] : "" })} />
                      )}
                    </div>
                    <select className="inp col-span-2 md:col-span-1" aria-label="Variant" value={l.variant} disabled={locked || !options.length} onChange={(e) => patch(l.key, { variant: e.target.value })}>
                      {(!l.variant || !options.length) && <option value={l.variant}>{item ? (options.length ? "Pick a variant" : "No variants") : "–"}</option>}
                      {options.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <input className="inp tabular-nums" type="number" min={1} step={1} inputMode="numeric" placeholder="Qty" aria-label="Quantity" aria-invalid={!!problem} value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} />
                    <div>
                      <input className="inp tabular-nums" type="number" min={1} step={1} inputMode="numeric" aria-label="Pack of" title="Pieces per unit: 2 for pairs" value={l.packOf} onChange={(e) => patch(l.key, { packOf: e.target.value })} />
                      {Number(l.packOf) > 1 && total > 0 && <div className="text-[11.5px] text-mut mt-1 tabular-nums">= {total} pieces</div>}
                    </div>
                    <input className="inp" placeholder="e.g. PO wording" aria-label="Line note" maxLength={300} value={l.note} onChange={(e) => patch(l.key, { note: e.target.value })} />
                    <button
                      type="button" aria-label={`Remove line ${i + 1}`} disabled={locked}
                      title={locked ? "Pieces are recorded on this line, so it cannot be removed" : "Remove line"}
                      className="grid place-items-center w-8 h-9 rounded-lg text-mut hover:bg-s2 hover:text-urgfg disabled:opacity-30 justify-self-end"
                      onClick={() => remove(l)}
                    >
                      <Icon name="x" size={16} />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[12px] text-mut tabular-nums">
                    {!l.was ? <span className="pill pill-info !h-5 !text-[11px]">New line</span>
                      : !locked ? <span>Nothing printed or sent yet: free to change or remove.</span>
                      : (
                        <>
                          <span className="pill !h-5 !text-[11px]">Printed {l.was.printed}</span>
                          <span className="pill !h-5 !text-[11px]">Sent {l.was.sent}</span>
                          <span>{l.was.minPieces > 0 ? `Cannot go below ${l.was.minPieces} pieces.` : "Only bad pieces recorded."} Item and variant are fixed; add a new line for a different one.</span>
                        </>
                      )}
                  </div>
                  {problem && <div className="text-[12.5px] text-urgfg mt-1" role="alert">{problem}</div>}
                </li>
              );
            })}
          </ul>
        </div>
        <button type="button" className="btn btn-ghost btn-sm self-start" onClick={add}><Icon name="plus" size={15} />Add an item</button>
        {removed.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-mut">
            <span>Will be removed when you save:</span>
            {removed.map((l) => (
              <button key={l.id} type="button" className="btn btn-ghost btn-sm" onClick={() => putBack(l)}>{itemLabel(l.item, l.variant)} · {l.ordered} pcs · Undo</button>
            ))}
          </div>
        )}
        <p className="text-[12px] text-mut">The order&apos;s status is worked out again when you save. If every piece left is already delivered, the order closes and cannot be edited again.</p>
        <Banner text={error} />
      </form>
    </Dialog>
  );
}
