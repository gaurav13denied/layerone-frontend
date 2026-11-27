"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { PO_ACCEPT, poFileProblem, uploadPoFile } from "./po-file";
import { Banner, Dialog, Field, ItemPicker, addDays, fmtDay, type ClientLite, type ItemLite, type LocationInfo } from "./shared";

export interface OrdersMeta {
  today: string; dueDateDefaultDays: number; dueSoonDays: number; farmName: string;
  locations: LocationInfo[]; badReasons: string[];
}
interface Line { key: number; itemId: string; variant: string; qty: string; packOf: string; note: string }
interface Warning { type: "recent" | "open_order"; orderId: string; ref: string; items: string[]; message: string }
interface Repeat {
  order: { id: string; ref: string; orderDate: string; type: "small" | "bulk" } | null;
  lines: { itemId: string; item: string; variant: string; qty: number; packOf: number; note: string }[];
}

const blank = (key: number): Line => ({ key, itemId: "", variant: "", qty: "", packOf: "1", note: "" });

/** New order: client, dates, type, reference and the items. No prices: they live in Billing. */
export function NewOrderDialog({ meta, clients, items, onClose, onSaved }: {
  meta: OrdersMeta; clients: ClientLite[]; items: ItemLite[]; onClose: () => void;
  /** `notice` is set when the order was saved but its PO file was not. */
  onSaved: (id: string, notice?: string) => void;
}) {
  const nextKey = useRef(1);
  const [clientId, setClientId] = useState("");
  const [orderDate, setOrderDate] = useState(meta.today);
  /** null = follow the default (order date + the farm's due days). */
  const [dueTyped, setDueTyped] = useState<string | null>(null);
  /** null = follow the client's usual type. */
  const [typeTyped, setTypeTyped] = useState<string | null>(null);
  const [ref, setRef] = useState("");
  const [po, setPo] = useState("");
  const [note, setNote] = useState("");
  const [poFile, setPoFile] = useState<File | null>(null);
  const [lines, setLines] = useState<Line[]>([blank(0)]);
  const [warnings, setWarnings] = useState<Warning[] | null>(null);
  const [repeated, setRepeated] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const client = clients.find((c) => c.id === clientId);
  const dueDate = dueTyped ?? (orderDate ? addDays(orderDate, meta.dueDateDefaultDays) : "");
  const type = typeTyped ?? client?.defaultOrderType ?? "small";
  // Shared items plus this client's own models.
  const pickable = items.filter((i) => i.active && (!i.clientId || i.clientId === clientId));
  const pieces = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.packOf) || 1), 0);

  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const addLine = () => setLines((ls) => [...ls, blank(nextKey.current++)]);

  function pickClient(id: string) {
    setClientId(id);
    setRepeated("");
    // A line holding another client's own model no longer fits.
    setLines((ls) => ls.map((l) => {
      const item = items.find((i) => i.id === l.itemId);
      return item?.clientId && item.clientId !== id ? { ...l, itemId: "", variant: "" } : l;
    }));
  }

  async function repeatLast() {
    setError("");
    try {
      const r = await api<Repeat>(`/orders/repeat?clientId=${clientId}`);
      if (!r.order) { setRepeated("This client has no earlier order to copy."); return; }
      const usable = r.lines.filter((l) => pickable.some((i) => i.id === l.itemId));
      if (!usable.length) { setRepeated("The items on the last order are no longer in the catalog."); return; }
      setLines(usable.map((l) => ({ key: nextKey.current++, itemId: l.itemId, variant: l.variant, qty: String(l.qty), packOf: String(l.packOf), note: l.note })));
      setTypeTyped(r.order.type);
      const skipped = r.lines.length - usable.length;
      setRepeated(`Copied ${usable.length} ${usable.length === 1 ? "line" : "lines"} from order ${r.order.ref} (${fmtDay(r.order.orderDate, meta.today)})${skipped ? `; ${skipped} hidden ${skipped === 1 ? "item was" : "items were"} left out` : ""}. Check the quantities.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function body() {
    return {
      clientId, orderDate, dueDate, type,
      ref: ref.trim(), poNumber: po.trim(), note: note.trim(),
      lines: lines.map((l) => ({ itemId: l.itemId, variant: l.variant, qty: Number(l.qty), packOf: Number(l.packOf) || 1, note: l.note.trim() })),
    };
  }

  function problem(): string {
    if (poFile && poFileProblem(poFile)) return poFileProblem(poFile);
    if (!clientId) return "Pick the client.";
    if (!orderDate || !dueDate) return "Set the order date and the due date.";
    if (dueDate < orderDate) return "The due date cannot be before the order date.";
    for (const [i, l] of lines.entries()) {
      const item = items.find((x) => x.id === l.itemId);
      if (!item) return `Line ${i + 1}: pick an item from the catalog.`;
      if (item.variants.length && !l.variant) return `Line ${i + 1}: pick a variant for ${item.name}.`;
      if (!(Number(l.qty) >= 1) || !Number.isInteger(Number(l.qty))) return `Line ${i + 1}: enter a whole quantity.`;
      if (!(Number(l.packOf) >= 1) || !Number.isInteger(Number(l.packOf))) return `Line ${i + 1}: pack units must be 1 or more.`;
    }
    return "";
  }

  async function save(force: boolean) {
    const p = problem();
    setError(p);
    if (p) return;
    setBusy(true);
    try {
      if (!force) {
        // Show duplicate warnings before anything is saved. They never block.
        const check = await api<{ warnings: Warning[] }>("/orders/check", { method: "POST", body: { clientId, lines: body().lines } });
        if (check.warnings.length) { setWarnings(check.warnings); return; }
      }
      const saved = await api<{ id: string }>("/orders", { method: "POST", body: body() });
      // The file needs the order's id, so it goes up right after. The order is saved either way:
      // a failed upload must not lead to saving the order a second time.
      let notice = "";
      if (poFile) {
        try {
          await uploadPoFile(saved.id, poFile);
        } catch (e) {
          notice = `The order is saved, but the PO file was not uploaded: ${(e as Error).message} Upload it again under PO file.`;
        }
      }
      onSaved(saved.id, notice);
    } catch (e) {
      setWarnings(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); save(false); };

  if (warnings) {
    return (
      <Dialog
        title="This looks like a duplicate" sub={`${client?.name} · ${pieces} pieces`} onClose={onClose} size="md"
        footer={<>
          <button className="btn btn-ghost" onClick={() => setWarnings(null)} disabled={busy}>Go back and edit</button>
          <button className="btn btn-pri ml-auto" onClick={() => save(true)} disabled={busy}>{busy ? "Saving…" : "Save anyway"}</button>
        </>}
      >
        <div className="flex flex-col gap-3">
          <p className="text-[13.5px] text-mut">Check these before saving. If this really is a new order, save it anyway.</p>
          {warnings.map((w) => (
            <div key={w.type + w.orderId} className="rounded-lg border border-att/40 bg-att/10 px-3.5 py-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-attfg">
                <span className="pill pill-att">{w.type === "recent" ? "Entered in the last 48 hours" : "Already on an open order"}</span>
                <span>Order {w.ref}</span>
              </div>
              <p className="text-[13.5px] mt-1.5">{w.message}</p>
            </div>
          ))}
          <Banner text={error} />
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="New order" sub="Prices are not entered here; bills read them from the price list." onClose={onClose} size="lg"
      footer={<>
        <span className="text-[13px] text-mut tabular-nums">{lines.length} {lines.length === 1 ? "line" : "lines"} · {pieces.toLocaleString("en-IN")} pieces</span>
        <button type="button" className="btn btn-ghost ml-auto" onClick={onClose}>Cancel</button>
        <button className="btn btn-pri" form="new-order" disabled={busy}>{busy ? "Checking…" : "Save order"}</button>
      </>}
    >
      <form id="new-order" onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Field label="Client" className="col-span-2">
            <select className="inp" value={clientId} onChange={(e) => pickClient(e.target.value)} required autoFocus>
              <option value="" disabled>Pick a client</option>
              {clients.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Order date">
            <input type="date" className="inp" value={orderDate} max={meta.today} onChange={(e) => setOrderDate(e.target.value)} required />
          </Field>
          <Field label="Due date" hint={dueTyped === null ? `Order date + ${meta.dueDateDefaultDays} days` : undefined}>
            <input type="date" className="inp" value={dueDate} min={orderDate} onChange={(e) => setDueTyped(e.target.value)} required />
          </Field>
          <Field label="Order type" hint={typeTyped === null && client ? "The client's usual type" : undefined}>
            <select className="inp" value={type} onChange={(e) => setTypeTyped(e.target.value)}>
              <option value="small">Small</option><option value="bulk">Bulk</option>
            </select>
          </Field>
          <Field label="Reference"><input className="inp" value={ref} maxLength={80} onChange={(e) => setRef(e.target.value)} placeholder="WA 10 Oct" /></Field>
          <Field label="PO number" className="col-span-2 lg:col-span-2"><input className="inp" value={po} maxLength={80} onChange={(e) => setPo(e.target.value)} placeholder="The client's PO name or number" /></Field>
          <Field label="PO file (optional)" hint="Photo or PDF, up to 5 MB. Uploaded when you save the order." className="col-span-2 lg:col-span-4">
            <input type="file" className="inp !h-auto py-1.5 text-[13px]" accept={PO_ACCEPT}
              onChange={(e) => { const f = e.target.files?.[0] ?? null; setPoFile(f); setError(f ? poFileProblem(f) : ""); }} />
          </Field>
        </div>

        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-[14px] flex-1">Items</h3>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!clientId} onClick={repeatLast} title={clientId ? "Copy the client's previous order" : "Pick a client first"}>
              <Icon name="clock" size={15} />Repeat last order
            </button>
          </div>
          {repeated && <p className="text-[12.5px] text-mut">{repeated}</p>}

          <div className="rounded-lg border border-line">
            <div className="hidden md:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_84px_84px_minmax(0,1.6fr)_32px] gap-2 px-3 py-2 bg-s2 border-b border-line rounded-t-lg text-[11px] font-semibold uppercase tracking-wide text-mut">
              <span>Item</span><span>Variant</span><span>Qty</span><span title="Pieces per unit: 2 for pairs">Pack of</span><span>Note</span><span />
            </div>
            <ul className="divide-y divide-line">
              {lines.map((l, i) => {
                const item = items.find((x) => x.id === l.itemId);
                const total = (Number(l.qty) || 0) * (Number(l.packOf) || 1);
                return (
                  <li key={l.key} className="grid grid-cols-2 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_84px_84px_minmax(0,1.6fr)_32px] gap-2 px-3 py-2.5 items-start">
                    <div className="col-span-2 md:col-span-1">
                      <ItemPicker items={pickable} value={l.itemId} onPick={(it) => patch(l.key, { itemId: it?.id ?? "", variant: it && it.variants.length === 1 ? it.variants[0] : "" })} />
                    </div>
                    <select className="inp col-span-2 md:col-span-1" aria-label="Variant" value={l.variant} disabled={!item?.variants.length} onChange={(e) => patch(l.key, { variant: e.target.value })}>
                      <option value="">{item ? (item.variants.length ? "Pick a variant" : "No variants") : "–"}</option>
                      {item?.variants.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <input className="inp tabular-nums" type="number" min={1} step={1} inputMode="numeric" placeholder="Qty" aria-label="Quantity" value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} />
                    <div>
                      <input className="inp tabular-nums" type="number" min={1} step={1} inputMode="numeric" aria-label="Pack of" title="Pieces per unit: 2 for pairs" value={l.packOf} onChange={(e) => patch(l.key, { packOf: e.target.value })} />
                      {Number(l.packOf) > 1 && total > 0 && <div className="text-[11.5px] text-mut mt-1 tabular-nums">= {total} pieces</div>}
                    </div>
                    <input className="inp" placeholder="e.g. PO wording" aria-label="Line note" maxLength={300} value={l.note} onChange={(e) => patch(l.key, { note: e.target.value })} />
                    <button
                      type="button" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1}
                      className="grid place-items-center w-8 h-9 rounded-lg text-mut hover:bg-s2 hover:text-urgfg disabled:opacity-30 justify-self-end"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      <Icon name="x" size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <button type="button" className="btn btn-ghost btn-sm self-start" onClick={addLine}><Icon name="plus" size={15} />Add another item</button>
        </section>

        <Field label="Note"><textarea className="inp" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the team should know about this order" /></Field>
        <Banner text={error} />
      </form>
    </Dialog>
  );
}
