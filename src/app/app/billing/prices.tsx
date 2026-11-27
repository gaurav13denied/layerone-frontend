"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Dialog, Empty, fmtStamp, itemLabel } from "../orders/shared";
import { SOURCE, downloadText, rs, type ClientOpt, type HistoryRow, type ItemOpt, type PriceRow } from "./shared";

interface GridRow { key: string; clientId: string; client: string; itemId: string; item: string; variant: string; price?: PriceRow }
interface ImportResult { created: number; updated: number; unchanged: number; errors: { row: number; message: string }[] }
type Field = "small" | "bulk";

/** One price, edited in place. Saves when you leave the box or press Enter; empty clears it. */
function PriceCell({ value, editable, label, onSave }: { value: number | null; editable: boolean; label: string; onSave: (v: number | null) => Promise<void> }) {
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<"" | "saving" | "bad">("");
  if (!editable) return <span className="tabular-nums">{value === null ? <span className="text-dim">–</span> : rs(value)}</span>;
  async function commit() {
    if (text === null) return;
    const t = text.replace(/[₹,\s]/g, "");
    const next = t === "" ? null : Number(t);
    if (next !== null && (!Number.isFinite(next) || next < 0)) return setState("bad");
    if (next === value) return setText(null);
    setState("saving");
    try {
      await onSave(next === null ? null : Math.round(next * 100) / 100);
      setText(null);
      setState("");
    } catch {
      setState("bad");
    }
  }
  return (
    <input
      className={`inp !w-28 !h-8 text-right tabular-nums ml-auto ${state === "bad" ? "!border-urg" : ""} ${state === "saving" ? "opacity-60" : ""}`}
      inputMode="decimal" aria-label={label} placeholder="–"
      value={text ?? (value === null ? "" : value.toFixed(2))}
      onChange={(e) => { setText(e.target.value); setState(""); }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") { setText(null); setState(""); }
      }}
    />
  );
}

/** Price list: one row per client and item, a Small and a Bulk price. Every bill reads from it. */
export function PriceListTab({ clients, items, canEdit, onChanged }: {
  clients: ClientOpt[]; items: ItemOpt[]; canEdit: boolean; onChanged: () => void;
}) {
  const [prices, setPrices] = useState<PriceRow[] | null>(null);
  const [clientId, setClientId] = useState("");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [percent, setPercent] = useState("");
  const [field, setField] = useState<"both" | Field>("both");
  const [added, setAdded] = useState<{ clientId: string; itemId: string; variant: string }[]>([]);
  const [history, setHistory] = useState<null | { title: string; query: string }>(null);
  const [imported, setImported] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api<PriceRow[]>("/prices").then(setPrices).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const changed = () => { load(); onChanged(); };
  const fail = (e: unknown) => setError((e as Error).message);

  async function save(row: GridRow, f: Field, value: number | null) {
    setError("");
    setNote("");
    try {
      await api("/prices", { method: "PUT", body: { clientId: row.clientId, itemId: row.itemId, variant: row.variant, [f]: value } });
      changed();
    } catch (e) {
      fail(e);
      throw e;
    }
  }
  async function adjust(sign: 1 | -1) {
    const p = Number(percent);
    if (!Number.isFinite(p) || p <= 0) return setError("Type the percent, like 5");
    setBusy(true);
    setError("");
    try {
      const res = await api<{ changed: number }>("/prices/adjust", { method: "POST", body: { ids: [...ticked], percent: sign * p, field } });
      setNote(`${res.changed} ${res.changed === 1 ? "row" : "rows"} ${sign > 0 ? "raised" : "lowered"} by ${p}%. Unsent bills now use the new prices; sent bills are unchanged.`);
      setTicked(new Set());
      setPercent("");
      changed();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      setImported(await api<ImportResult>("/prices/import", { method: "POST", body: { csv: await f.text() } }));
      changed();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }
  const exportCsv = () => downloadText(`/prices/export${clientId ? `?clientId=${clientId}` : ""}`, "price-list.csv", "text/csv;charset=utf-8").catch(fail);

  if (!prices) return error ? <Banner text={error} /> : <div className="card h-72 animate-pulse !bg-s2" />;

  const activeClients = clients.filter((c) => c.active);
  const usable = items.filter((i) => i.active);
  if (activeClients.length === 0 || usable.length === 0) {
    return (
      <Empty
        icon="users" title="Add clients and catalog items first"
        text="A price belongs to a client and an item. Add them once under Clients & CRM, then set the prices here."
        action={<Link href="/app/crm" className="btn btn-pri"><Icon name="arrow" size={16} />Open Clients &amp; CRM</Link>}
      />
    );
  }

  /* ----- the grid's rows ----- */
  const k = (c: string, i: string, v: string) => `${c}|${i}|${v}`;
  const byKey = new Map(prices.map((p) => [k(p.clientId, p.itemId, p.variant), p]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const client = clients.find((c) => c.id === clientId);
  let rows: GridRow[];
  if (client) {
    // Every item this client can order, priced or not, so a missing price is easy to see and fill.
    const mine = usable.filter((i) => !i.clientId || i.clientId === client.id);
    const base = mine.map((i) => ({ clientId: client.id, itemId: i.id, variant: "" }));
    const extra = [
      ...prices.filter((p) => p.clientId === client.id && (p.variant !== "" || !mine.some((i) => i.id === p.itemId))),
      ...added.filter((a) => a.clientId === client.id),
    ].map((p) => ({ clientId: client.id, itemId: p.itemId, variant: p.variant }));
    const seen = new Set<string>();
    rows = [...base, ...extra]
      .filter((r) => { const key = k(r.clientId, r.itemId, r.variant); if (seen.has(key)) return false; seen.add(key); return true; })
      .map((r) => {
        const key = k(r.clientId, r.itemId, r.variant);
        const price = byKey.get(key);
        return { key, ...r, client: client.name, item: price?.item || itemById.get(r.itemId)?.name || "Item", price };
      })
      .sort((a, b) => a.item.localeCompare(b.item) || a.variant.localeCompare(b.variant));
  } else {
    rows = prices.map((p) => ({ key: k(p.clientId, p.itemId, p.variant), clientId: p.clientId, client: p.client, itemId: p.itemId, item: p.item, variant: p.variant, price: p }));
  }
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => !needle || [r.client, r.item, r.variant].some((v) => v.toLowerCase().includes(needle)));
  const tickable = shown.filter((r) => r.price).map((r) => r.price!.id);
  const allTicked = tickable.length > 0 && tickable.every((id) => ticked.has(id));
  const unpriced = client ? rows.filter((r) => r.variant === "" && (!r.price || (r.price.small === null && r.price.bulk === null))).length : 0;
  const toggle = (id: string) => setTicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <section className="flex flex-col gap-3">
      <Banner text={error} />
      {note && <div role="status" className="rounded-lg border border-ok/40 bg-ok/10 text-okfg px-3.5 py-2.5 text-[13px]">{note}</div>}
      {imported && (
        <div role="status" className="rounded-lg border border-line bg-s1 px-3.5 py-3 text-[13px] flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold">Import finished:</span>
            <span>{imported.created} new, {imported.updated} changed, {imported.unchanged} the same{imported.errors.length > 0 && <span className="text-urgfg">, {imported.errors.length} not read</span>}</span>
            <button className="btn btn-ghost btn-sm ml-auto" onClick={() => setImported(null)}>Close</button>
          </div>
          {imported.errors.length > 0 && (
            <ul className="text-urgfg max-h-40 overflow-y-auto">
              {imported.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select className="inp sm:!w-56" aria-label="Client" value={clientId} onChange={(e) => { setClientId(e.target.value); setTicked(new Set()); }}>
          <option value="">All clients (priced rows)</option>
          {activeClients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="search" className="inp sm:!w-56" placeholder="Search item or client" aria-label="Search prices" value={q} onChange={(e) => setQ(e.target.value)} />
        {client && unpriced > 0 && <span className="pill pill-att">{unpriced} {unpriced === 1 ? "item has" : "items have"} no price</span>}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <button className="btn btn-ghost btn-sm" onClick={() => setHistory({ title: client ? `Price changes · ${client.name}` : "Price changes", query: client ? `?clientId=${client.id}` : "" })}><Icon name="clock" size={15} />History</button>
          <button className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={prices.length === 0}><Icon name="arrow" size={15} className="rotate-90" />Export CSV</button>
          {canEdit && (
            <>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => file.current?.click()}><Icon name="arrow" size={15} className="-rotate-90" />Import CSV</button>
              <input ref={file} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
            </>
          )}
        </div>
      </div>

      {canEdit && ticked.size > 0 && (
        <div className="card px-3.5 py-2.5 flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-medium tabular-nums">{ticked.size} {ticked.size === 1 ? "row" : "rows"} ticked</span>
          <select className="inp !w-36 !h-8" aria-label="Which price" value={field} onChange={(e) => setField(e.target.value as "both" | Field)}>
            <option value="both">Small and Bulk</option><option value="small">Small only</option><option value="bulk">Bulk only</option>
          </select>
          <span className="inline-flex items-center gap-1.5">
            <input className="inp !w-20 !h-8 text-right tabular-nums" inputMode="decimal" placeholder="5" aria-label="Percent" value={percent} onChange={(e) => setPercent(e.target.value)} />
            <span className="text-mut text-[13px]">%</span>
          </span>
          <button className="btn btn-pri btn-sm" disabled={busy || !percent.trim()} onClick={() => adjust(1)}>Raise</button>
          <button className="btn btn-sm" disabled={busy || !percent.trim()} onClick={() => adjust(-1)}>Lower</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setTicked(new Set())}>Clear</button>
        </div>
      )}

      {shown.length === 0 ? (
        rows.length === 0 ? (
          <Empty icon="bill" title="No prices yet" text="Pick a client above to see every item they can order and type its Small and Bulk price. Or import your price list from Excel as a CSV file." />
        ) : <div className="card px-4 py-8 text-center text-mut text-[13.5px]">No prices match.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="tbl min-w-[760px]">
            <thead>
              <tr>
                {canEdit && <th className="w-8 !pr-0"><input type="checkbox" aria-label="Tick all rows" checked={allTicked} onChange={() => setTicked(allTicked ? new Set() : new Set(tickable))} /></th>}
                {!client && <th>Client</th>}
                <th>Item</th><th>Colour</th><th className="!text-right">Small (₹)</th><th className="!text-right">Bulk (₹)</th><th>Last change</th><th />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const item = itemById.get(r.itemId);
                const free = item?.variants.filter((v) => !rows.some((x) => x.clientId === r.clientId && x.itemId === r.itemId && x.variant === v)) ?? [];
                return (
                  <tr key={r.key}>
                    {canEdit && <td className="!pr-0">{r.price && <input type="checkbox" aria-label={`Tick ${r.item}`} checked={ticked.has(r.price.id)} onChange={() => toggle(r.price!.id)} />}</td>}
                    {!client && <td className="font-semibold max-w-[200px] truncate">{r.client}</td>}
                    <td className="max-w-[260px]"><div className="font-medium truncate">{r.item}</div></td>
                    <td>
                      {r.variant ? <span className="pill pill-info">{r.variant}</span> : <span className="text-mut text-[12.5px]">All colours</span>}
                      {canEdit && r.variant === "" && free.length > 0 && (
                        <select
                          className="ml-2 bg-transparent text-[12px] text-pri cursor-pointer outline-none" aria-label={`Add a colour price for ${r.item}`} value=""
                          onChange={(e) => { if (e.target.value) setAdded((a) => [...a, { clientId: r.clientId, itemId: r.itemId, variant: e.target.value }]); if (!client) setClientId(r.clientId); }}
                        >
                          <option value="">+ colour price</option>
                          {free.map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="text-right"><PriceCell value={r.price?.small ?? null} editable={canEdit} label={`Small price, ${itemLabel(r.item, r.variant)}`} onSave={(v) => save(r, "small", v)} /></td>
                    <td className="text-right"><PriceCell value={r.price?.bulk ?? null} editable={canEdit} label={`Bulk price, ${itemLabel(r.item, r.variant)}`} onSave={(v) => save(r, "bulk", v)} /></td>
                    <td className="text-[12.5px] text-mut whitespace-nowrap">{r.price ? <>{fmtStamp(r.price.updatedAt)}{r.price.updatedBy && ` · ${r.price.updatedBy}`}</> : "–"}</td>
                    <td className="text-right">
                      {r.price && (
                        <button className="btn btn-ghost btn-sm" title="History of this price" aria-label={`History of ${r.item}`}
                          onClick={() => setHistory({ title: `${itemLabel(r.item, r.variant)} · ${r.client}`, query: `?priceId=${r.price!.id}` })}>
                          <Icon name="clock" size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[12.5px] text-mut">
        Small and Bulk follow the order&apos;s type. A colour price wins over the all-colours price. Changes reach new and unsent bills; bills already sent keep the rate they were sent with.
        {canEdit && " To import, export first, edit in Excel, save as CSV and import it back (columns: Client, Item, Variant, Small, Bulk)."}
      </p>

      {history && <HistoryDrawer title={history.title} query={history.query} onClose={() => setHistory(null)} />}
    </section>
  );
}

function HistoryDrawer({ title, query, onClose }: { title: string; query: string; onClose: () => void }) {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<HistoryRow[]>(`/prices/history${query}`).then(setRows).catch((e) => setError(e.message));
  }, [query]);
  const money = (n: number | null) => (n === null ? "–" : rs(n));
  return (
    <Dialog drawer size="md" title={title} sub="Every change: old price, new price, when and who." onClose={onClose}>
      <Banner text={error} />
      {!rows ? (!error && <div className="h-48 rounded-lg bg-s2 animate-pulse" />) : rows.length === 0 ? (
        <p className="text-mut text-[13.5px] py-8 text-center">No changes recorded yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {rows.map((h) => (
            <li key={h.id} className="py-2.5 flex items-start gap-3">
              <span className={`pill mt-0.5 ${h.field === "bulk" ? "pill-pri" : ""}`}>{h.field === "bulk" ? "Bulk" : "Small"}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] tabular-nums">
                  <span className="text-mut line-through">{money(h.old)}</span>
                  <Icon name="arrow" size={13} className="inline mx-1.5 text-dim" />
                  <span className="font-semibold">{money(h.new)}</span>
                </div>
                <div className="text-[12px] text-mut truncate">{itemLabel(h.item, h.variant)} · {h.client}</div>
              </div>
              <div className="text-right text-[12px] text-mut flex-none">
                <div>{fmtStamp(h.at)}</div>
                <div>{h.by || "–"} · {SOURCE[h.source] ?? h.source}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
