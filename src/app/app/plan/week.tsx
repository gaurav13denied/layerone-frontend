"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import {
  Card, Empty, ErrorBox, Field, PRINTER_STATE, Progress, ROW_STATUS, addDaysYmd, dayLabel, hours, plural, when,
  type Overview, type PlanPrinter, type Row,
} from "./ui";

export interface WeekActions {
  busy: boolean;
  generate: () => void;
  publish: (id: string) => void;
  discard: (id: string) => void;
  /** Resolves to an error message, or "" when the change was saved. */
  changeRow: (id: string, change: { printerId?: string; locked?: boolean; plates?: number }) => Promise<string>;
  setWeek: (ymd: string) => void;
  openProfiles: () => void;
}

function Flags({ row }: { row: Row }) {
  return (
    <>
      {row.locked && <span className="pill pill-info" title="Locked rows never move in a re-plan"><Icon name="shield" size={12} />Locked</span>}
      {row.eveningStart && <span className="pill pill-att" title="One plate runs 8 hours or more"><Icon name="clock" size={12} />Start before you leave</span>}
      {row.carriedCount > 0 && (
        <span className={`pill ${row.carriedFlag ? "pill-urg" : "pill-att"}`} title="Planned in an earlier week and not printed">
          Carried {plural(row.carriedCount, "week")}
        </span>
      )}
      {row.status !== "planned" && row.status !== "carried" && <span className={`pill ${ROW_STATUS[row.status].pill}`}>{ROW_STATUS[row.status].label}</span>}
    </>
  );
}

function Orders({ row }: { row: Row }) {
  if (!row.allocations.length) return <span className="text-dim text-[12.5px]">Extra plates, no order</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {row.allocations.map((a, i) => (
        <span key={i} className={`pill ${a.late ? "pill-urg" : a.kind === "shelf" ? "pill-info" : ""}`}
          title={`${a.client ? `${a.client} · ` : ""}${a.qty} pieces${a.dueDate ? ` · due ${dayLabel(a.dueDate)}` : ""}${a.late ? " · starts after its latest start" : ""}`}>
          {a.orderRef}<span className="opacity-70 tabular-nums">×{a.qty}</span>
          {a.dueDate && <span className="opacity-70">{dayLabel(a.dueDate)}</span>}
        </span>
      ))}
    </div>
  );
}

function PrinterLane({ printer, multiLocation, canEdit, busy, onLock, onEdit }: {
  printer: PlanPrinter; multiLocation: boolean; canEdit: boolean; busy: boolean; onLock: (r: Row) => void; onEdit: (r: Row) => void;
}) {
  const state = PRINTER_STATE[printer.state] ?? PRINTER_STATE.idle;
  const pct = printer.capacityHours > 0 ? Math.round((printer.plannedHours / printer.capacityHours) * 100) : 0;
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 border-b border-line">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-[14px] truncate">{printer.name}</h3>
            <span className={`pill ${state.pill}`}>{state.label}</span>
            {printer.hasAMS && <span className="pill">AMS</span>}
          </div>
          <div className="text-[12px] text-mut truncate">
            {[printer.model, multiLocation ? printer.location : ""].filter(Boolean).join(" · ") || "Printer"}
          </div>
        </div>
        <div className="w-full sm:w-64" title={printer.capacityLearned ? "Capacity is the average busy hours of the last 4 weeks" : "Capacity is 16 hours a day until there are 4 weeks of job data"}>
          <div className="flex justify-between text-[12px] text-mut mb-1 tabular-nums">
            <span>{hours(printer.plannedHours)} planned of {hours(printer.capacityHours)}</span><span>{pct}%</span>
          </div>
          <div className="bar"><i style={{ width: `${Math.min(100, pct)}%`, background: pct > 100 ? "var(--urg)" : pct > 85 ? "var(--att)" : undefined }} /></div>
        </div>
      </div>
      {printer.rows.length === 0 ? (
        <p className="px-5 py-4 text-[13px] text-dim">Nothing planned on this printer.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl min-w-[860px]">
            <thead>
              <tr>
                <th>Item</th><th className="!text-right">Plates</th><th className="!text-right">Pieces</th><th className="!text-right">Hours</th>
                <th>Counts toward</th><th className="w-[170px]">Printed</th>{canEdit && <th />}
              </tr>
            </thead>
            <tbody>
              {printer.rows.map((r) => (
                <tr key={r.id} className={r.status === "done" ? "opacity-60" : ""}>
                  <td>
                    <div className="font-semibold">{r.item}</div>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {r.filament && <span className="text-[12px] text-mut mr-1">{r.filament}</span>}
                      <Flags row={r} />
                    </div>
                  </td>
                  <td className="text-right tabular-nums">{r.plates}<span className="text-dim text-[12px]"> ×{r.piecesPerPlate}</span></td>
                  <td className="text-right tabular-nums font-semibold">{r.pieces}</td>
                  <td className="text-right tabular-nums">{hours(r.estHours)}</td>
                  <td><Orders row={r} /></td>
                  <td><Progress done={r.printedPieces} of={r.pieces} /></td>
                  {canEdit && (
                    <td>
                      <div className="flex justify-end gap-1.5 whitespace-nowrap">
                        <button className="btn btn-sm btn-ghost" disabled={busy} aria-pressed={r.locked} onClick={() => onLock(r)}>
                          <Icon name="shield" size={14} />{r.locked ? "Unlock" : "Lock"}
                        </button>
                        <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => onEdit(r)}>Move / edit</button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function RowModal({ row, printers, multiLocation, onClose, onSave }: {
  row: Row; printers: PlanPrinter[]; multiLocation: boolean; onClose: () => void; onSave: WeekActions["changeRow"];
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const msg = await onSave(row.id, { printerId: String(f.get("printerId")), plates: Number(f.get("plates")), locked: f.get("locked") === "on" });
    setBusy(false);
    if (msg) setError(msg);
    else onClose();
  }
  return (
    <Modal title={`Adjust ${row.item}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Printer" hint="A printer that cannot print this item is refused.">
          <select name="printerId" className="inp" defaultValue={row.printerId}>
            {printers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}{multiLocation && p.location ? ` · ${p.location}` : ""} · {hours(Math.max(0, p.capacityHours - p.plannedHours))} free
              </option>
            ))}
          </select>
        </Field>
        <Field label="Plates" hint={`${row.piecesPerPlate} pieces and ${Math.round(row.minutesPerPlate)} min a plate. Fewer plates hand pieces back to the next re-plan.`}>
          <input name="plates" type="number" min={1} max={500} step={1} required defaultValue={row.plates} className="inp tabular-nums" />
        </Field>
        <label className="flex items-center gap-2.5 text-[13.5px]">
          <input name="locked" type="checkbox" defaultChecked={row.locked} className="w-4 h-4 accent-[var(--pri)]" />
          Lock this row, so a re-plan never moves it
        </label>
        <ErrorBox text={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function WeekPanel({ data, actions }: { data: Overview; actions: WeekActions }) {
  const [edit, setEdit] = useState<Row | null>(null);
  const { canEdit } = data;
  const plan = data.showing === "draft" ? data.draft : data.published;
  const isCurrent = data.week === data.currentWeek;
  const rows = data.printers.flatMap((p) => p.rows);
  const whys = [...data.printers.flatMap((p) => p.rows.map((r) => ({ r, printer: p.name }))), ...data.orphanRows.map((r) => ({ r, printer: "Removed printer" }))]
    .filter((x) => x.r.why.length);

  const weekNav = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center rounded-lg border border-line bg-s1 overflow-hidden">
        <button aria-label="Previous week" className="grid place-items-center w-9 h-9 text-mut hover:bg-s2 hover:text-fg" onClick={() => actions.setWeek(addDaysYmd(data.week, -7))}>
          <Icon name="chev" size={16} className="rotate-180" />
        </button>
        <div className="px-3 text-[13.5px] font-medium tabular-nums whitespace-nowrap">{dayLabel(data.week)} – {dayLabel(data.weekEnd)}</div>
        <button aria-label="Next week" className="grid place-items-center w-9 h-9 text-mut hover:bg-s2 hover:text-fg" onClick={() => actions.setWeek(addDaysYmd(data.week, 7))}>
          <Icon name="chev" size={16} />
        </button>
      </div>
      {isCurrent ? <span className="pill pill-pri">This week</span> : <button className="btn btn-sm btn-ghost" onClick={() => actions.setWeek(data.currentWeek)}>Back to this week</button>}
    </div>
  );

  /* ----- nothing to show yet ----- */
  if (!plan) {
    const s = data.setup;
    return (
      <div className="flex flex-col gap-4">
        {weekNav}
        {s.printers === 0 ? (
          <Empty icon="printer" title="Add your printers first" text="The plan fills each printer's week, so it needs at least one active printer."
            action={<Link href="/app/printing" className="btn btn-pri mt-1">Go to Printing</Link>} />
        ) : s.openOrders === 0 ? (
          <Empty icon="orders" title="No open orders to plan" text="The plan is made from the pieces still to print on open orders, plus shelf restocks. Add an order and come back."
            action={<Link href="/app/orders" className="btn btn-pri mt-1">Go to Orders</Link>} />
        ) : data.isPast ? (
          <Empty icon="plan" title="No plan was published for this week" text="Past weeks cannot be planned again." />
        ) : (
          <Empty icon="plan" title={isCurrent ? "No plan for this week yet" : "No plan for this week"}
            text={`${plural(s.openOrders, "open order")} across ${plural(s.printers, "printer")}. Generate fills each printer by due date and real capacity; you then move, lock and publish.`}
            action={canEdit
              ? <button className="btn btn-pri mt-1" disabled={actions.busy} onClick={actions.generate}><Icon name="plan" size={16} />{actions.busy ? "Planning…" : "Generate plan"}</button>
              : <span className="text-[12.5px] text-dim">An owner or manager generates the plan.</span>} />
        )}
        {s.itemsWithoutProfile > 0 && s.printers > 0 && <ProfileNotice count={s.itemsWithoutProfile} onOpen={actions.openProfiles} />}
      </div>
    );
  }

  const draft = plan.status === "draft";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {weekNav}
        <div className="flex-1" />
        {canEdit && !data.isPast && (
          <div className="flex flex-wrap gap-2">
            {draft && <button className="btn btn-sm btn-ghost" disabled={actions.busy} onClick={() => actions.discard(plan.id)}>Discard draft</button>}
            <button className="btn btn-sm btn-ghost" disabled={actions.busy} onClick={actions.generate}>{actions.busy ? "Planning…" : isCurrent ? "Re-plan this week" : "Re-plan"}</button>
            {draft && <button className="btn btn-sm btn-pri" disabled={actions.busy} onClick={() => actions.publish(plan.id)}><Icon name="check" size={15} />Publish</button>}
          </div>
        )}
      </div>

      {draft ? (
        <div className="rounded-[10px] border border-att/40 bg-att/10 px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="pill pill-att">Draft</span>
          <span className="text-[13.5px]">
            Generated {when(plan.generatedAt)}{plan.generatedBy ? ` by ${plan.generatedBy}` : ""}. The team does not see it until it is published.
            {data.published ? ` The plan published ${when(data.published.publishedAt)} stays live until then.` : ""}
          </span>
        </div>
      ) : (
        <div className="rounded-[10px] border border-line bg-s1 px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="pill pill-ok"><Icon name="check" size={12} />Published</span>
          <span className="text-[13.5px] text-mut">{when(plan.publishedAt)}{plan.publishedBy ? ` by ${plan.publishedBy}` : ""}</span>
          {data.setup.notOnPlanOrders > 0 && !data.isPast && (
            <span className="text-[13.5px] text-attfg font-medium">
              {plural(data.setup.notOnPlanOrders, "open order")} not on the plan{canEdit ? ": re-plan to place them." : "."}
            </span>
          )}
        </div>
      )}

      {data.setup.itemsWithoutProfile > 0 && <ProfileNotice count={data.setup.itemsWithoutProfile} onOpen={actions.openProfiles} />}

      {(data.atRisk.length > 0 || data.notFit.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          {data.atRisk.length > 0 && (
            <Card title="Orders at risk" sub="The plan cannot meet these due dates">
              <ul className="border-t border-line divide-y divide-line">
                {data.atRisk.map((a) => (
                  <li key={a.orderId} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/app/orders?order=${a.orderId}`} className="font-semibold text-[13.5px] hover:text-pri">{a.client ? `${a.client} · ` : ""}{a.orderRef}</Link>
                      <span className="pill pill-urg">{a.text}</span>
                    </div>
                    <p className="text-[12.5px] text-mut mt-1">{a.reason}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {data.notFit.length > 0 && (
            <Card title="Doesn't fit" sub="Work left over after planning, with a suggested fix">
              <ul className="border-t border-line divide-y divide-line">
                {data.notFit.map((n, i) => (
                  <li key={`${n.demandId}-${i}`} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[13.5px]">{n.itemName}</span>
                      <span className="pill tabular-nums">{plural(n.qty, "piece")}</span>
                      <span className="text-[12.5px] text-mut">
                        {n.kind === "shelf" ? "Shelf restock" : `${n.client ? `${n.client} · ` : ""}${n.orderRef}`}{n.dueDate ? ` · due ${dayLabel(n.dueDate)}` : ""}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-mut mt-1">{n.reason}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-[12.5px]">
                      <span className="lbl">Fix</span>
                      {n.code === "profile"
                        ? <button className="font-medium text-pri hover:underline" onClick={actions.openProfiles}>{n.fix}</button>
                        : <span className="font-medium">{n.fix}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {rows.length === 0 && data.orphanRows.length === 0 ? (
        <Empty icon="plan" title="Nothing could be placed" text="Every piece of open work is on the Doesn't fit list above. Fix the reasons listed, then re-plan." />
      ) : (
        data.printers.map((p) => (
          <PrinterLane key={p.id} printer={p} multiLocation={data.multiLocation} canEdit={canEdit && !data.isPast} busy={actions.busy}
            onLock={(r) => void actions.changeRow(r.id, { locked: !r.locked })} onEdit={setEdit} />
        ))
      )}

      {data.orphanRows.length > 0 && (
        <Card title="Rows on a printer that is gone" sub="The printer was removed or switched off after the plan was made. Move these rows, or re-plan.">
          <ul className="border-t border-line divide-y divide-line">
            {data.orphanRows.map((r) => (
              <li key={r.id} className="px-5 py-3 flex flex-wrap items-center gap-3">
                <span className="font-semibold text-[13.5px]">{r.item}</span>
                <span className="text-[12.5px] text-mut tabular-nums">{plural(r.plates, "plate")} · {r.pieces} pieces · {hours(r.estHours)}</span>
                <span className="flex-1" />
                {canEdit && <button className="btn btn-sm btn-ghost" onClick={() => setEdit(r)}>Move</button>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {whys.length > 0 && (
        <details className="card group">
          <summary className="flex items-center gap-2 px-5 py-3.5 cursor-pointer list-none text-[14px] font-semibold select-none">
            <Icon name="chev" size={16} className="text-mut transition-transform group-open:rotate-90" />
            How the plan chose printers
            <span className="text-[12.5px] font-normal text-mut">latest start = due date − delivery days − packing buffer</span>
          </summary>
          <ul className="border-t border-line divide-y divide-line">
            {whys.map(({ r, printer }) => (
              <li key={r.id} className="px-5 py-3">
                <div className="text-[13.5px] font-semibold">{r.item} <span className="font-normal text-mut">on {printer}</span></div>
                <ul className="mt-1 flex flex-col gap-1">
                  {r.why.map((w, i) => <li key={i} className="text-[12.5px] text-mut">{w}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        </details>
      )}

      {edit && <RowModal row={edit} printers={data.printers} multiLocation={data.multiLocation} onClose={() => setEdit(null)} onSave={actions.changeRow} />}
    </div>
  );
}

function ProfileNotice({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <div className="rounded-[10px] border border-info/40 bg-info/10 px-4 py-3 flex flex-wrap items-center gap-3">
      <span className="text-[13.5px] flex-1 min-w-[220px]">
        {plural(count, "item")} on open orders {count === 1 ? "has" : "have"} no print profile, so the plan cannot place {count === 1 ? "it" : "them"}.
      </span>
      <button className="btn btn-sm btn-ghost" onClick={onOpen}>Add print profiles</button>
    </div>
  );
}
