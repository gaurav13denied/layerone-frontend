"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api, inr } from "@/lib/api";
import { ErrorBox, Field, MOVE_LABEL, Swatch, isoDay, kg, num, shortDate, type Bill, type Line, type Loc, type Move, type Overview, type Supplier } from "./ui";

/** Runs one save: tracks busy and error, calls `onDone` when it worked. */
function useSave(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}

const n = (f: FormData, k: string) => Number(f.get(k)) || 0;
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function LineHead({ line }: { line: Line }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-s2/60 px-3.5 py-2.5">
      <Swatch hex={line.colourHex} size={16} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-[13.5px] truncate">{line.name}</div>
        <div className="text-[12px] text-mut">{line.locationName} · {num(line.spoolKg)} kg spools</div>
      </div>
      <div className="text-right">
        <div className="font-semibold tabular-nums">{kg(line.kgOnHand)}</div>
        <div className="text-[11.5px] text-mut">on hand</div>
      </div>
    </div>
  );
}

/* ---------- add / edit a filament line ---------- */

export function LineModal({ line, locations, defaultSafetyPct, onClose, onDone }: {
  line?: Line; locations: Loc[]; defaultSafetyPct: number; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  const [useHex, setUseHex] = useState(!!line?.colourHex);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      material: s(f, "material"), brand: s(f, "brand"), colour: s(f, "colour"),
      colourHex: useHex ? s(f, "colourHex") : "",
      spoolKg: n(f, "spoolKg"), safetyPct: Math.round(n(f, "safetyPct")),
    };
    save(() => line
      ? api(`/filament/lines/${line.id}`, { method: "PATCH", body })
      : api("/filament/lines", { method: "POST", body: { ...body, locationId: s(f, "locationId") || undefined } }));
  };
  const active = locations.filter((l) => l.active);
  return (
    <Modal title={line ? "Edit filament line" : "Add a filament line"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-[13px] text-mut -mt-2">One material, brand and colour at one location. Stock, price and counts are worked out from the stock log and supplier bills.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Material"><input name="material" required maxLength={40} defaultValue={line?.material} autoFocus={!line} className="inp" placeholder="PLA" /></Field>
          <Field label="Brand"><input name="brand" maxLength={60} defaultValue={line?.brand} className="inp" placeholder="PolyMax" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Colour"><input name="colour" required maxLength={40} defaultValue={line?.colour} className="inp" placeholder="Black" /></Field>
          <Field label="Swatch">
            <div className="flex items-center gap-2 h-9">
              <input type="checkbox" checked={useHex} onChange={(e) => setUseHex(e.target.checked)} className="accent-pri w-4 h-4" aria-label="Show a colour swatch" />
              <input type="color" name="colourHex" defaultValue={line?.colourHex || "#888888"} disabled={!useHex}
                className="h-9 w-14 rounded-lg border border-line bg-s1 p-1 disabled:opacity-40" aria-label="Swatch colour" />
              <span className="text-[12px] text-dim">{useHex ? "Shown as a dot" : "No swatch"}</span>
            </div>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Spool size (kg)"><input name="spoolKg" type="number" required min={0.05} max={50} step="0.05" defaultValue={line?.spoolKg ?? 1} className="inp tabular-nums" /></Field>
          <Field label="Safety %" hint="Extra kept on top of the plan and a week of use">
            <input name="safetyPct" type="number" required min={0} max={200} step="1" defaultValue={line?.safetyPct ?? defaultSafetyPct} className="inp tabular-nums" />
          </Field>
        </div>
        {!line && active.length > 1 && (
          <Field label="Location">
            <select name="locationId" className="inp" defaultValue={active.find((l) => l.isDefault)?.id ?? active[0].id}>
              {active.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        )}
        <ErrorBox text={error} />
        <div className="flex gap-2">
          <button className="btn btn-pri flex-1" disabled={busy}>{busy ? "Saving…" : line ? "Save changes" : "Add line"}</button>
          {line && (
            <button type="button" className={`btn btn-ghost ${line.active ? "!text-urgfg" : ""}`} disabled={busy}
              onClick={() => save(() => api(`/filament/lines/${line.id}`, { method: "PATCH", body: { active: !line.active } }))}>
              {line.active ? "Archive" : "Restore"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

/* ---------- opening stock ---------- */

export function OpeningModal({ line, fraction, onClose, onDone }: {
  line: Line; fraction: Overview["settings"]["openSpoolFraction"]; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  const [v, setV] = useState({ sealedSpools: 0, openFull: 0, openHalf: 0, openLow: 0 });
  const total = (v.sealedSpools + v.openFull * fraction.full + v.openHalf * fraction.half + v.openLow * fraction.low) * line.spoolKg;
  const input = (key: keyof typeof v, label: string, hint: string) => (
    <Field label={label} hint={hint}>
      <input type="number" min={0} max={key === "sealedSpools" ? 10000 : 1000} step={1} value={v[key] || ""} placeholder="0" className="inp tabular-nums"
        onChange={(e) => setV({ ...v, [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
    </Field>
  );
  return (
    <Modal title="Opening stock" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(() => api(`/filament/lines/${line.id}/opening`, { method: "POST", body: v })); }}>
        <LineHead line={line} />
        <p className="text-[13px] text-mut">Count what is on the shelf today. This is entered once; after that, use a count check to correct the stock.</p>
        {input("sealedSpools", "Sealed spools", `${num(line.spoolKg)} kg each`)}
        <div className="grid grid-cols-3 gap-3">
          {input("openFull", "Open · full", `${num(fraction.full * line.spoolKg)} kg`)}
          {input("openHalf", "Open · half", `${num(fraction.half * line.spoolKg)} kg`)}
          {input("openLow", "Open · low", `${num(fraction.low * line.spoolKg)} kg`)}
        </div>
        <div className="flex items-center justify-between rounded-lg bg-pri/10 px-3.5 py-2.5">
          <span className="text-[13px] font-medium">Opening stock</span>
          <span className="font-semibold tabular-nums text-pri">{kg(total)}</span>
        </div>
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy || total <= 0}>{busy ? "Saving…" : "Save opening stock"}</button>
      </form>
    </Modal>
  );
}

/* ---------- count check ---------- */

export function CountModal({ line, mismatchPct, onClose, onDone }: { line: Line; mismatchPct: number; onClose: () => void; onDone: () => void }) {
  const { busy, error, save } = useSave(onDone);
  const [counted, setCounted] = useState("");
  const value = counted === "" ? null : Number(counted);
  const diff = value === null ? null : Math.round((value - line.kgOnHand) * 1000) / 1000;
  const pct = diff === null ? 0 : line.kgOnHand > 0 ? (Math.abs(diff) / line.kgOnHand) * 100 : diff !== 0 ? 100 : 0;
  const off = pct > mismatchPct;
  return (
    <Modal title="Count check" onClose={onClose}>
      <form className="flex flex-col gap-4"
        onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save(() => api(`/filament/lines/${line.id}/count`, { method: "POST", body: { countedKg: value ?? 0, note: s(f, "note") || undefined } })); }}>
        <LineHead line={line} />
        <Field label="Counted on the shelf (kg)" hint="Weigh or estimate every spool of this line, sealed and open.">
          <input type="number" required min={0} step="0.001" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus className="inp tabular-nums" placeholder={String(line.kgOnHand)} />
        </Field>
        {diff !== null && (
          <div className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${off ? "border-att/40 bg-att/10 text-attfg" : "border-line bg-s2/60"}`}>
            {diff === 0
              ? "Matches the stock log. The count date will be updated."
              : <><b className="font-semibold tabular-nums">{diff > 0 ? "+" : "−"}{kg(Math.abs(diff))}</b> will be logged as a count adjustment ({num(pct, 1)}% off).{off && ` That is over ${mismatchPct}%, so it will be flagged as a mismatch.`}</>}
          </div>
        )}
        <Field label="Note (optional)"><input name="note" maxLength={200} className="inp" placeholder="e.g. two spools found in the dry box" /></Field>
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy || value === null}>{busy ? "Saving…" : "Save count"}</button>
      </form>
    </Modal>
  );
}

/* ---------- log usage by hand ---------- */

export function UsageModal({ line, onClose, onDone }: { line: Line; onClose: () => void; onDone: () => void }) {
  const { busy, error, save } = useSave(onDone);
  const [type, setType] = useState<"used" | "waste">("used");
  const [today] = useState(() => isoDay());
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const day = s(f, "day");
    // an earlier day is logged at noon that day; today is logged as now
    const at = day && day !== isoDay() ? new Date(`${day}T12:00:00`).toISOString() : undefined;
    save(() => api(`/filament/lines/${line.id}/usage`, { method: "POST", body: { kg: n(f, "kg"), type, at, note: s(f, "note") || undefined } }));
  };
  return (
    <Modal title="Log usage" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <LineHead line={line} />
        <p className="text-[13px] text-mut">Print jobs will log their own filament once Printing is linked to items. Until then, enter what was used or wasted here.</p>
        <div className="grid grid-cols-2 gap-2">
          {(["used", "waste"] as const).map((t) => (
            <button type="button" key={t} onClick={() => setType(t)} aria-pressed={type === t}
              className={`text-left rounded-lg border p-3 transition-colors ${type === t ? "border-pri bg-pri/10" : "border-line hover:border-pri/40"}`}>
              <div className="text-[13.5px] font-semibold">{t === "used" ? "Used" : "Waste"}</div>
              <div className="text-[12px] text-mut">{t === "used" ? "Went into good prints" : "Failed prints, bad pieces, purge"}</div>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kg"><input name="kg" type="number" required min={0.001} max={10000} step="0.001" autoFocus className="inp tabular-nums" placeholder="0.5" /></Field>
          <Field label="Day"><input name="day" type="date" required defaultValue={today} max={today} className="inp" /></Field>
        </div>
        <Field label="Note (optional)"><input name="note" maxLength={200} className="inp" placeholder="e.g. Desk Dragon ×40" /></Field>
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : type === "used" ? "Log used filament" : "Log waste"}</button>
      </form>
    </Modal>
  );
}

/* ---------- stock log for one line ---------- */

export function HistoryModal({ line, onClose }: { line: Line; onClose: () => void }) {
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<Move[]>(`/filament/moves?lineId=${line.id}`).then(setMoves).catch((e) => setError(e.message));
  }, [line.id]);
  useEffect(() => { load(); }, [load]);
  return (
    <Modal title="Stock log" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <LineHead line={line} />
        <ErrorBox text={error} />
        {!moves && !error && <div className="h-32 rounded-lg bg-s2 animate-pulse" />}
        {moves?.length === 0 && <p className="text-[13px] text-mut">Nothing logged yet. Start with the opening stock.</p>}
        {moves && moves.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {moves.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <span className={`pill ${MOVE_LABEL[m.type].pill}`}>{MOVE_LABEL[m.type].label}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] text-mut truncate">{shortDate(m.at)}{m.byName ? ` · ${m.byName}` : m.refType && m.refType !== "manual" ? ` · ${m.refType}` : ""}</div>
                  {m.note && <div className="text-[12.5px] truncate">{m.note}</div>}
                </div>
                <span className={`font-semibold tabular-nums text-[13.5px] ${m.kg < 0 ? "" : "text-okfg"}`}>{m.kg > 0 ? "+" : m.kg < 0 ? "−" : ""}{kg(Math.abs(m.kg))}</span>
              </li>
            ))}
          </ul>
        )}
        {moves?.length === 200 && <p className="text-[12px] text-dim">Showing the latest 200 entries.</p>}
      </div>
    </Modal>
  );
}

/* ---------- supplier ---------- */

export function SupplierModal({ supplier, onClose, onDone }: { supplier?: Supplier; onClose: () => void; onDone: () => void }) {
  const { busy, error, save } = useSave(onDone);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = { name: s(f, "name"), contact: s(f, "contact"), leadTimeDays: Math.round(n(f, "leadTimeDays")) };
    save(() => supplier ? api(`/filament/suppliers/${supplier.id}`, { method: "PATCH", body }) : api("/filament/suppliers", { method: "POST", body }));
  };
  return (
    <Modal title={supplier ? "Edit supplier" : "Add a supplier"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Name"><input name="name" required minLength={2} maxLength={120} defaultValue={supplier?.name} autoFocus={!supplier} className="inp" placeholder="PolyMax Filaments" /></Field>
        <Field label="Contact" hint="Phone, WhatsApp number or email"><input name="contact" maxLength={120} defaultValue={supplier?.contact} className="inp" placeholder="+91 98765 43210" /></Field>
        <Field label="Delivery takes (days)"><input name="leadTimeDays" type="number" required min={0} max={120} step={1} defaultValue={supplier?.leadTimeDays ?? 7} className="inp tabular-nums" /></Field>
        <ErrorBox text={error} />
        <div className="flex gap-2">
          <button className="btn btn-pri flex-1" disabled={busy}>{busy ? "Saving…" : supplier ? "Save changes" : "Add supplier"}</button>
          {supplier && (
            <button type="button" className={`btn btn-ghost ${supplier.active ? "!text-urgfg" : ""}`} disabled={busy}
              onClick={() => save(() => api(`/filament/suppliers/${supplier.id}`, { method: "PATCH", body: { active: !supplier.active } }))}>
              {supplier.active ? "Archive" : "Restore"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

/* ---------- supplier bill: enter / edit ---------- */

interface DraftLine { key: number; lineId: string; kg: string; pricePerKg: string }

export function BillModal({ bill, lines, locations, suppliers, onClose, onDone }: {
  bill?: Bill; lines: Line[]; locations: Loc[]; suppliers: Supplier[]; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  const activeLocations = locations.filter((l) => l.active || l.id === bill?.locationId);
  const usableSuppliers = suppliers.filter((x) => x.active || x.id === bill?.supplierId);
  const [locationId, setLocationId] = useState(bill?.locationId ?? activeLocations.find((l) => l.isDefault)?.id ?? activeLocations[0]?.id ?? "");
  const [rows, setRows] = useState<DraftLine[]>(() =>
    bill ? bill.lines.map((l, i) => ({ key: i, lineId: l.lineId, kg: String(l.kg), pricePerKg: String(l.pricePerKg) })) : [{ key: 0, lineId: "", kg: "", pricePerKg: "" }]);
  const [gst, setGst] = useState(bill ? String(bill.gst) : "");
  const [today] = useState(() => isoDay());

  const here = lines.filter((l) => l.locationId === locationId && (l.active || rows.some((r) => r.lineId === l.id)));
  const subtotal = rows.reduce((sum, r) => sum + (Number(r.kg) || 0) * (Number(r.pricePerKg) || 0), 0);
  const total = subtotal + (Number(gst) || 0);
  const patch = (key: number, change: Partial<DraftLine>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const pickLine = (key: number, lineId: string) => {
    const last = lines.find((l) => l.id === lineId)?.pricePerKgLatest;
    const row = rows.find((r) => r.key === key);
    patch(key, { lineId, ...(row && !row.pricePerKg && last ? { pricePerKg: String(last) } : {}) });
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      supplierId: s(f, "supplierId"), invoiceNo: s(f, "invoiceNo"),
      date: new Date(`${s(f, "date")}T12:00:00`).toISOString(), locationId,
      lines: rows.map((r) => ({ lineId: r.lineId, kg: Number(r.kg) || 0, pricePerKg: Number(r.pricePerKg) || 0 })),
      gst: Number(gst) || 0,
    };
    save(() => bill ? api(`/filament/bills/${bill.id}`, { method: "PATCH", body }) : api("/filament/bills", { method: "POST", body }));
  };

  if (!usableSuppliers.length || !lines.some((l) => l.active)) {
    return (
      <Modal title="New supplier bill" onClose={onClose}>
        <p className="text-[13.5px] text-mut">
          A bill needs {!usableSuppliers.length ? "a supplier" : "at least one filament line"} first. Add {!usableSuppliers.length ? "one under Suppliers" : "one on the Stock board"}, then come back.
        </p>
      </Modal>
    );
  }

  return (
    <Modal title={bill ? "Edit supplier bill" : "New supplier bill"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-[13px] text-mut -mt-2">Type the bill as it is printed. Stock changes only when you confirm it.</p>
        <Field label="Supplier">
          <select name="supplierId" required className="inp" defaultValue={bill?.supplierId ?? (usableSuppliers.length === 1 ? usableSuppliers[0].id : "")}>
            <option value="" disabled>Choose a supplier</option>
            {usableSuppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Invoice number"><input name="invoiceNo" required maxLength={60} defaultValue={bill?.invoiceNo} className="inp font-mono" placeholder="PM-1042" /></Field>
          <Field label="Invoice date"><input name="date" type="date" required defaultValue={bill ? bill.date.slice(0, 10) : today} max={today} className="inp" /></Field>
        </div>
        {activeLocations.length > 1 && (
          <Field label="Delivered to" hint="Filament is bought per location and never moved between them.">
            <select className="inp" value={locationId} onChange={(e) => { setLocationId(e.target.value); setRows([{ key: 0, lineId: "", kg: "", pricePerKg: "" }]); }}>
              {activeLocations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        )}

        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-[minmax(0,1fr)_72px_84px_28px] gap-2 lbl">
            <span>Filament line</span><span>Kg</span><span>₹ per kg</span><span />
          </div>
          {rows.map((r) => (
            <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_72px_84px_28px] gap-2 items-center">
              <select required className="inp !px-2" value={r.lineId} onChange={(e) => pickLine(r.key, e.target.value)} aria-label="Filament line">
                <option value="" disabled>Choose</option>
                {here.filter((l) => l.id === r.lineId || !rows.some((o) => o.lineId === l.id)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              <input type="number" required min={0.001} step="0.001" value={r.kg} onChange={(e) => patch(r.key, { kg: e.target.value })} className="inp !px-2 tabular-nums" aria-label="Kg" placeholder="10" />
              <input type="number" required min={0} step="0.01" value={r.pricePerKg} onChange={(e) => patch(r.key, { pricePerKg: e.target.value })} className="inp !px-2 tabular-nums" aria-label="Rupees per kg" placeholder="800" />
              <button type="button" aria-label="Remove line" disabled={rows.length === 1} onClick={() => setRows(rows.filter((o) => o.key !== r.key))}
                className="grid place-items-center w-7 h-7 rounded-lg text-mut hover:bg-s2 hover:text-urgfg disabled:opacity-30"><Icon name="x" size={15} /></button>
            </div>
          ))}
          {!here.length && <p className="text-[12.5px] text-attfg">No filament lines at this location yet.</p>}
          {rows.length < here.length && (
            <button type="button" className="btn btn-ghost btn-sm self-start"
              onClick={() => setRows([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, lineId: "", kg: "", pricePerKg: "" }])}>
              <Icon name="plus" size={14} />Add line
            </button>
          )}
        </div>

        <dl className="rounded-lg border border-line divide-y divide-line text-[13.5px]">
          <div className="flex items-center justify-between px-3.5 py-2"><dt className="text-mut">Lines</dt><dd className="tabular-nums">{inr(subtotal)}</dd></div>
          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
            <dt className="text-mut">GST (₹)</dt>
            <dd><input type="number" min={0} step="0.01" value={gst} onChange={(e) => setGst(e.target.value)} className="inp !h-8 !w-28 text-right tabular-nums" placeholder="0" aria-label="GST amount in rupees" /></dd>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{inr(total)}</dd></div>
        </dl>
        <ErrorBox text={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : bill ? "Save bill" : "Save bill (not confirmed yet)"}</button>
      </form>
    </Modal>
  );
}

/* ---------- supplier bill: view, confirm ---------- */

export function BillViewModal({ bill, canEdit, multiLocation, onEdit, onClose, onDone }: {
  bill: Bill; canEdit: boolean; multiLocation: boolean; onEdit: () => void; onClose: () => void; onDone: () => void;
}) {
  const { busy, error, save } = useSave(onDone);
  const open = bill.status === "uploaded";
  return (
    <Modal title={`Bill ${bill.invoiceNo}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{bill.supplierName}</div>
            <div className="text-[12.5px] text-mut">{shortDate(bill.date)}{multiLocation ? ` · ${bill.locationName}` : ""}</div>
          </div>
          <span className={`pill ${open ? "pill-att" : "pill-ok"}`}>{open ? "Not confirmed" : "Confirmed"}</span>
        </div>
        <div className="rounded-lg border border-line overflow-hidden">
          <table className="tbl">
            <thead><tr><th>Filament line</th><th className="!text-right">Kg</th><th className="!text-right">₹ per kg</th><th className="!text-right">Amount</th></tr></thead>
            <tbody>
              {bill.lines.map((l) => (
                <tr key={l.lineId}>
                  <td><span className="flex items-center gap-2"><Swatch hex={l.colourHex} />{l.name}</span></td>
                  <td className="text-right tabular-nums">{num(l.kg)}</td>
                  <td className="text-right tabular-nums">{inr(l.pricePerKg)}</td>
                  <td className="text-right tabular-nums">{inr(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="rounded-lg border border-line divide-y divide-line text-[13.5px]">
          <div className="flex justify-between px-3.5 py-2"><dt className="text-mut">Lines · {kg(bill.kg)}</dt><dd className="tabular-nums">{inr(bill.subtotal)}</dd></div>
          <div className="flex justify-between px-3.5 py-2"><dt className="text-mut">GST</dt><dd className="tabular-nums">{inr(bill.gst)}</dd></div>
          <div className="flex justify-between px-3.5 py-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{inr(bill.total)}</dd></div>
        </dl>
        {open ? (
          <p className="text-[13px] text-mut">Confirming adds {kg(bill.kg)} to stock at {bill.locationName} and sets each line&rsquo;s latest price. A confirmed bill can no longer be edited.</p>
        ) : (
          <p className="text-[13px] text-mut">Confirmed{bill.confirmedAt ? ` on ${shortDate(bill.confirmedAt)}` : ""}. Its stock is in the log, so it can only be viewed.</p>
        )}
        <ErrorBox text={error} />
        {open && canEdit && (
          <div className="flex gap-2">
            <button className="btn btn-pri flex-1" disabled={busy} onClick={() => save(() => api(`/filament/bills/${bill.id}/confirm`, { method: "POST" }))}>
              <Icon name="check" size={15} />{busy ? "Confirming…" : "Confirm and add to stock"}
            </button>
            <button className="btn btn-ghost" disabled={busy} onClick={onEdit}>Edit</button>
            <button className="btn btn-ghost !text-urgfg" disabled={busy}
              onClick={() => { if (confirm(`Remove bill ${bill.invoiceNo}? It was never confirmed, so no stock changes.`)) save(() => api(`/filament/bills/${bill.id}`, { method: "DELETE" })); }}>
              Remove
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
