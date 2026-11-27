"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";
import {
  Banner, Card, Empty, ErrorBox, Field, JOB_RESULT, Skeleton, dayLabel, duration, plural, when,
  type FileName, type FileNames, type HarvestBoard, type Idle, type Job, type Review, type Sheet,
} from "./ui";

const waited = (min: number) => (min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${Math.floor(min / 1440)} d`);

/** Last week's idle time in one line, always with how much of the week was actually watched. */
function IdleLine({ idle }: { idle?: Idle }) {
  return (
    <p className="px-5 pb-3 text-[13px] text-mut">
      {!idle || idle.idleHours === null
        ? "No idle time to show: the printers were not watched in working hours that week."
        : <><b className="text-fg font-semibold tabular-nums">{idle.idleHours} printer-hours idle</b> in working hours: {idle.waitingToHarvestHours} h waiting to be harvested, {idle.idleWorkPlannedHours} h with work planned, {idle.idleNothingPlannedHours} h with nothing planned. Watched {idle.observedPct ?? 0}% of working hours; the rest is unknown.</>}
    </p>
  );
}

/* ================= confirm a harvest ================= */

export function ConfirmModal({ sheet, badReasons, onClose, onDone }: { sheet: Sheet; badReasons: string[]; onClose: () => void; onDone: (note: string) => void }) {
  const [good, setGood] = useState(String(sheet.countedPieces || ""));
  const [bad, setBad] = useState("0");
  const [reason, setReason] = useState("");
  const [line, setLine] = useState(sheet.countsToward?.orderLineId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hasBad = Number(bad) > 0;
  const shelf = sheet.countsToward?.kind === "shelf";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await api<{ counted: { orderRef: string; qty: number }[]; extra: number; shelf: string }>(`/printing/jobs/${sheet.id}/harvest`, {
        method: "POST",
        body: { good: Number(good), bad: Number(bad), ...(hasBad ? { badReason: reason } : {}), ...(line && !shelf ? { orderLineId: line } : {}) },
      });
      const parts = res.counted.map((c) => `${c.qty} to ${c.orderRef}`);
      if (res.extra) parts.push(`${res.extra} not counted toward any order`);
      onDone([parts.length ? `Harvest confirmed: ${parts.join(", ")}.` : "Harvest confirmed.", res.shelf].filter(Boolean).join(" "));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Harvest plate" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-s2 p-3.5 text-[13px]">
          <div className="col-span-2"><dt className="lbl">File</dt><dd className="font-medium break-all">{sheet.jobName || "–"}</dd></div>
          <div><dt className="lbl">Printer</dt><dd>{sheet.printer}</dd></div>
          <div><dt className="lbl">Finished</dt><dd>{when(sheet.endedAt)}</dd></div>
          <div><dt className="lbl">On the plate</dt><dd>{sheet.item} · {plural(sheet.countedPieces, "piece")}</dd></div>
          <div><dt className="lbl">Stock goes to</dt><dd>{sheet.location || "Main"}</dd></div>
        </dl>

        {shelf ? (
          <div className="text-[13.5px]"><span className="lbl block mb-1">Counts toward</span>Shelf restock</div>
        ) : sheet.orderOptions.length ? (
          <Field label="Counts toward" hint="Pieces over what this order still needs go to the next oldest order for the item.">
            <select className="inp" value={line} onChange={(e) => setLine(e.target.value)}>
              {sheet.orderOptions.map((o) => (
                <option key={o.orderLineId} value={o.orderLineId}>{o.client} · {o.orderRef} · due {dayLabel(o.dueDate)} · {o.left} left</option>
              ))}
            </select>
          </Field>
        ) : (
          <p className="rounded-lg border border-att/40 bg-att/10 px-3 py-2 text-[13px] text-attfg">
            No open order needs this item. The harvest is still confirmed on the job, but the pieces are not added to any order.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Good pieces">
            <input className="inp tabular-nums" type="number" min={0} step={1} required autoFocus value={good} onChange={(e) => setGood(e.target.value)} />
          </Field>
          <Field label="Bad pieces">
            <input className="inp tabular-nums" type="number" min={0} step={1} required value={bad} onChange={(e) => setBad(e.target.value)} />
          </Field>
        </div>
        {hasBad && (
          <Field label="Reason for bad pieces" hint="Bad pieces are logged as filament waste.">
            <select className="inp" required value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Pick a reason</option>
              {badReasons.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
        )}
        <ErrorBox text={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Confirm harvest"}</button>
        </div>
      </form>
    </Modal>
  );
}

function SheetList({ sheets, canHarvest, onConfirm, onName }: { sheets: Sheet[]; canHarvest: boolean; onConfirm: (s: Sheet) => void; onName: (jobName: string) => void }) {
  return (
    <ul className="border-t border-line divide-y divide-line">
      {sheets.map((s) => (
        <li key={s.id} className="px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[13.5px]">{s.printer}</span>
              {s.newFileName ? <span className="pill pill-att">New file name</span> : <span className="text-[13.5px]">{s.item}</span>}
              {!s.newFileName && <span className="pill tabular-nums">{plural(s.countedPieces, "piece")} counted</span>}
            </div>
            <div className="text-[12.5px] text-mut mt-0.5 truncate">
              {s.jobName || "No file name"} · finished {when(s.endedAt)} · waiting {waited(s.waitingMinutes)}
            </div>
            <div className="text-[12.5px] mt-0.5">
              {s.countsToward
                ? <span className="text-mut">Counts toward <span className="text-fg font-medium">{s.countsToward.kind === "shelf" ? "Shelf restock" : `${s.countsToward.client} · ${s.countsToward.orderRef}`}</span></span>
                : !s.newFileName && <span className="text-attfg">No open order for this item</span>}
              {s.nextJob && <span className="text-mut"> · next on this printer: <span className="text-fg font-medium">{s.nextJob}</span></span>}
            </div>
          </div>
          {canHarvest && (s.newFileName
            ? <button className="btn btn-sm btn-ghost" onClick={() => onName(s.jobName)}>Which item is it?</button>
            : <button className="btn btn-sm btn-pri" onClick={() => onConfirm(s)}><Icon name="check" size={15} />{s.ready ? "Harvest plate" : "Confirm"}</button>)}
        </li>
      ))}
    </ul>
  );
}

function FailureSelect({ job, reasons, canHarvest, onSaved }: { job: Job; reasons: string[]; canHarvest: boolean; onSaved: () => void }) {
  const [error, setError] = useState("");
  if (!canHarvest) return <span className="text-[13px]">{job.failureReason || <span className="text-dim">No reason given</span>}</span>;
  return (
    <span className="flex flex-col gap-1">
      <select aria-label={`Failure reason for ${job.jobName}`} className="inp !h-[30px] !text-[13px] w-44" value={job.failureReason}
        onChange={(e) => api(`/printing/jobs/${job.id}/failure`, { method: "POST", body: { reason: e.target.value } }).then(onSaved).catch((err) => setError(err.message))}>
        <option value="">No reason given</option>
        {reasons.map((r) => <option key={r}>{r}</option>)}
      </select>
      <ErrorBox text={error} />
    </span>
  );
}

export function HarvestPanel({ board, canHarvest, onChanged, onName }: {
  board: HarvestBoard | null; canHarvest: boolean; onChanged: (note?: string) => void; onName: (jobName: string) => void;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  if (!board) return <Skeleton />;
  const nothing = !board.ready.length && !board.unconfirmed.length && !board.failed.length && !board.recent.length;
  if (nothing) {
    return <Empty icon="printer" title="Nothing to harvest yet" text="When a printer finishes a job it shows here with the pieces counted and the order they count toward. Jobs come from live printer status, or from the Started and Finished taps on manual printers." />;
  }
  return (
    <div className="flex flex-col gap-4">
      {board.noFilamentLine > 0 && (
        <div className="rounded-[10px] border border-info/40 bg-info/10 px-4 py-3 text-[13.5px]">
          {plural(board.noFilamentLine, "job")} could not be logged to Filament: the item&rsquo;s profile names a filament line that is not set up under Filament at that location.
        </div>
      )}
      <Card title="Ready to harvest" sub={board.ready.length ? "The plate is still on the printer" : "No finished plates waiting on a printer"}>
        {board.ready.length > 0 && <SheetList sheets={board.ready} canHarvest={canHarvest} onConfirm={setSheet} onName={onName} />}
      </Card>
      {board.unconfirmed.length > 0 && (
        <Card title="Harvest log: not confirmed" sub="Finished jobs nobody confirmed. They also come up in Monday's weekly review.">
          <SheetList sheets={board.unconfirmed} canHarvest={canHarvest} onConfirm={setSheet} onName={onName} />
        </Card>
      )}
      {board.failed.length > 0 && (
        <Card title="Failed jobs" sub="Last 14 days. Zero pieces; the plate is back on the plan.">
          <div className="overflow-x-auto border-t border-line">
            <table className="tbl min-w-[720px]">
              <thead><tr><th>Printer</th><th>File</th><th>Item</th><th>Stopped</th><th className="!text-right">Reached</th><th>Reason</th></tr></thead>
              <tbody>
                {board.failed.map((j) => (
                  <tr key={j.id}>
                    <td className="font-semibold">{j.printer}</td>
                    <td className="max-w-[220px] truncate">{j.jobName || "–"}</td>
                    <td>{j.item ?? <span className="pill pill-att">New file name</span>}</td>
                    <td className="whitespace-nowrap">{when(j.endedAt)}</td>
                    <td className="text-right tabular-nums">{j.stoppedAtPct ?? 0}%</td>
                    <td><FailureSelect job={j} reasons={board.failureReasons} canHarvest={canHarvest} onSaved={() => onChanged()} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {board.recent.length > 0 && (
        <Card title="Recently confirmed">
          <div className="overflow-x-auto border-t border-line">
            <table className="tbl min-w-[720px]">
              <thead><tr><th>Printer</th><th>Item</th><th className="!text-right">Good</th><th className="!text-right">Bad</th><th>Reason</th><th>Confirmed</th><th>By</th></tr></thead>
              <tbody>
                {board.recent.map((j) => (
                  <tr key={j.id}>
                    <td className="font-semibold">{j.printer}</td>
                    <td>{j.item}</td>
                    <td className="text-right tabular-nums font-semibold">{j.good}</td>
                    <td className={`text-right tabular-nums ${j.bad ? "text-attfg font-semibold" : "text-dim"}`}>{j.bad ?? 0}</td>
                    <td>{j.badReason || <span className="text-dim">–</span>}</td>
                    <td className="whitespace-nowrap">{when(j.harvestedAt)}</td>
                    <td>{j.harvestedBy || <span className="text-dim">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {sheet && <ConfirmModal sheet={sheet} badReasons={board.badReasons} onClose={() => setSheet(null)} onDone={(note) => { setSheet(null); onChanged(note); }} />}
    </div>
  );
}

/* ================= new file names ================= */

const NEW_ITEM = "__new";

export function LinkModal({ name, catalog, canAddItem, onClose, onDone }: {
  name: FileName; catalog: FileNames["catalog"]; canAddItem: boolean; onClose: () => void; onDone: () => void;
}) {
  const [itemId, setItemId] = useState(name.guess?.itemId ?? "");
  const [variant, setVariant] = useState(name.guess?.variant ?? "");
  const [pieces, setPieces] = useState(String(name.piecesPerPlate ?? ""));
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = catalog.find((c) => c.id === itemId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let id = itemId;
      if (itemId === NEW_ITEM) id = (await api<{ id: string }>("/items", { method: "POST", body: { name: newName.trim() } })).id;
      await api("/printing/job-links", { method: "POST", body: { jobName: name.jobName, itemId: id, variant: itemId === NEW_ITEM ? "" : variant, piecesPerPlate: Number(pieces) } });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="New file name" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="rounded-lg bg-s2 p-3.5">
          <div className="lbl">File</div>
          <div className="font-medium break-all text-[13.5px]">{name.jobName}</div>
          <div className="text-[12.5px] text-mut mt-0.5">{plural(name.jobs, "job")} · last on {name.printer || "a printer"} · {when(name.lastSeenAt)}</div>
        </div>
        <Field label="Which catalog item is it?" hint={name.guess && itemId === name.guess.itemId ? "Best guess from the file name. Change it if it is wrong." : "Saved once and used for every later job with this name."}>
          <select className="inp" required value={itemId} onChange={(e) => { setItemId(e.target.value); setVariant(""); }}>
            <option value="">Pick an item</option>
            {catalog.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            {canAddItem && <option value={NEW_ITEM}>+ Add a new item to the catalog</option>}
          </select>
        </Field>
        {itemId === NEW_ITEM && (
          <Field label="New item name"><input className="inp" required minLength={2} maxLength={80} value={newName} onChange={(e) => setNewName(e.target.value)} /></Field>
        )}
        {item && item.variants.length > 0 && (
          <Field label="Variant">
            <select className="inp" required value={variant} onChange={(e) => setVariant(e.target.value)}>
              <option value="">Pick a variant</option>
              {item.variants.map((v) => <option key={v}>{v}</option>)}
            </select>
          </Field>
        )}
        <Field label="Pieces per plate" hint={name.piecesPerPlate ? `Read from "x${name.piecesPerPlate}" in the file name.` : "How many pieces one plate of this file prints."}>
          <input className="inp tabular-nums" type="number" min={1} step={1} required value={pieces} onChange={(e) => setPieces(e.target.value)} />
        </Field>
        <ErrorBox text={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save link"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ================= job log ================= */

export function JobsPanel({ names, refreshKey, canHarvest, onName }: {
  names: FileNames | null; refreshKey: number; canHarvest: boolean; onName: (jobName: string) => void;
}) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [printer, setPrinter] = useState("");
  const [q, setQ] = useState("");
  const [onlyNew, setOnlyNew] = useState(false);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (result) params.set("result", result);
    if (onlyNew) params.set("newFileName", "1");
    api<Job[]>(`/printing/jobs${params.size ? `?${params}` : ""}`).then((list) => { setJobs(list); setError(""); }).catch((e) => setError(e.message));
  }, [result, onlyNew]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const printers = [...new Set((jobs ?? []).map((j) => j.printer))].sort();
  const needle = q.trim().toLowerCase();
  const shown = (jobs ?? []).filter((j) => (!printer || j.printer === printer) && (!needle || [j.jobName, j.item ?? "", j.printer].some((v) => v.toLowerCase().includes(needle))));

  return (
    <div className="flex flex-col gap-4">
      <Banner text={error} />
      {names && names.names.length > 0 && (
        <Card title="New file names" sub="Say once which catalog item each file is. Jobs under these names are not counted until then.">
          <ul className="border-t border-line divide-y divide-line">
            {names.names.map((n) => {
              const guess = n.guess && names.catalog.find((c) => c.id === n.guess!.itemId);
              return (
                <li key={n.jobName} className="px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1 basis-64">
                    <div className="font-semibold text-[13.5px] break-all">{n.jobName}</div>
                    <div className="text-[12.5px] text-mut">
                      {plural(n.jobs, "job")} · {n.printer || "a printer"} · {when(n.lastSeenAt)}
                      {guess && <> · looks like <span className="text-fg font-medium">{guess.name}{n.guess!.variant ? ` (${n.guess!.variant})` : ""}</span></>}
                      {n.piecesPerPlate && <> · {n.piecesPerPlate} per plate</>}
                    </div>
                  </div>
                  {canHarvest && <button className="btn btn-sm btn-pri" onClick={() => onName(n.jobName)}>Which item is it?</button>}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card title="Job log" sub="One record per print, built from printer status"
        action={
          <div className="flex flex-wrap gap-2">
            <input className="inp !h-[30px] !text-[13px] w-44" placeholder="Search file, item, printer" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search jobs" />
            <select className="inp !h-[30px] !text-[13px] w-36" value={result} onChange={(e) => setResult(e.target.value)} aria-label="Result">
              <option value="">All results</option>
              {Object.entries(JOB_RESULT).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="inp !h-[30px] !text-[13px] w-36" value={printer} onChange={(e) => setPrinter(e.target.value)} aria-label="Printer">
              <option value="">All printers</option>
              {printers.map((p) => <option key={p}>{p}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-[13px] text-mut whitespace-nowrap">
              <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} className="w-4 h-4 accent-[var(--pri)]" />New file names
            </label>
          </div>
        }>
        {!jobs ? (
          <div className="px-5 pb-5"><Skeleton rows={2} /></div>
        ) : shown.length === 0 ? (
          <p className="px-5 pb-5 text-[13px] text-dim">{jobs.length ? "No jobs match these filters." : "No print jobs yet. They appear as printers start and finish prints."}</p>
        ) : (
          <div className="overflow-x-auto border-t border-line">
            <table className="tbl min-w-[980px]">
              <thead>
                <tr><th>Started</th><th>Printer</th><th>File</th><th>Item</th><th>Result</th><th className="!text-right">Time</th><th className="!text-right">Counted</th><th className="!text-right">Good / bad</th><th>Harvest</th></tr>
              </thead>
              <tbody>
                {shown.map((j) => (
                  <tr key={j.id}>
                    <td className="whitespace-nowrap">{when(j.startedAt)}</td>
                    <td className="font-semibold whitespace-nowrap">{j.printer}</td>
                    <td className="max-w-[220px] truncate" title={j.jobName}>{j.jobName || <span className="text-dim">–</span>}</td>
                    <td>
                      {j.item ?? (canHarvest && j.jobName
                        ? <button className="pill pill-att hover:brightness-95" onClick={() => onName(j.jobName)}>New file name</button>
                        : <span className="pill pill-att">New file name</span>)}
                    </td>
                    <td>
                      <span className={`pill ${JOB_RESULT[j.result].pill}`}>{JOB_RESULT[j.result].label}</span>
                      {j.result === "failed" && <span className="text-[12px] text-mut ml-1.5">{j.stoppedAtPct ?? 0}%{j.failureReason ? ` · ${j.failureReason}` : ""}</span>}
                    </td>
                    <td className="text-right tabular-nums whitespace-nowrap">{j.result === "printing" ? <span className="text-dim">–</span> : duration(j.minutes)}</td>
                    <td className="text-right tabular-nums">{j.countedPieces || <span className="text-dim">–</span>}</td>
                    <td className="text-right tabular-nums">{j.confirmed ? `${j.good ?? 0} / ${j.bad ?? 0}` : <span className="text-dim">–</span>}</td>
                    <td>
                      {j.confirmed ? <span className="text-[12.5px] text-mut">{j.harvestedBy || "Confirmed"}</span>
                        : j.result === "done" ? <span className="pill pill-att">Not confirmed</span> : <span className="text-dim">–</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ================= weekly review ================= */

export function ReviewPanel({ refreshKey, canHarvest, onChanged, onName }: {
  refreshKey: number; canHarvest: boolean; onChanged: (note?: string) => void; onName: (jobName: string) => void;
}) {
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const load = useCallback(() => {
    api<Review>("/printing/review").then((r) => { setReview(r); setError(""); }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  async function done() {
    setBusy(true);
    await api("/printing/review/done", { method: "POST" }).then(() => onChanged("Weekly review marked done.")).catch((e) => setError(e.message));
    setBusy(false);
    load();
  }

  if (!review) return error ? <Banner text={error} /> : <Skeleton />;
  const left = review.unconfirmed.length;
  return (
    <div className="flex flex-col gap-4">
      <Banner text={error} />
      <section className="card p-5 flex flex-wrap items-center gap-4">
        <span className={`grid place-items-center w-10 h-10 rounded-xl flex-none ${review.done ? "bg-ok/12 text-okfg" : "bg-att/15 text-attfg"}`}>
          <Icon name={review.done ? "check" : "clock"} size={20} />
        </span>
        <div className="flex-1 min-w-[220px]">
          <h2 className="font-semibold text-[14px]">Weekly review · week of {dayLabel(review.week)}</h2>
          <p className="text-[13px] text-mut mt-0.5">
            {review.done
              ? `Done ${when(review.doneAt)}${review.doneBy ? ` by ${review.doneBy}` : ""}.`
              : left
                ? `${plural(left, "harvest")} nobody confirmed. Confirm good and bad pieces for each, then mark the review done.`
                : "Every finished job has been confirmed. Mark the review done."}
          </p>
        </div>
        {canHarvest && (
          <button className={`btn ${review.done ? "btn-ghost" : "btn-pri"}`} disabled={busy} onClick={done}>
            <Icon name="check" size={16} />{review.done ? "Mark done again" : "Review done"}
          </button>
        )}
      </section>

      {left > 0 ? (
        <Card title="Harvests to confirm" sub="Fix exceptions and mark bad pieces">
          <SheetList sheets={review.unconfirmed} canHarvest={canHarvest} onConfirm={setSheet} onName={onName} />
        </Card>
      ) : (
        <Empty icon="check" title="No unconfirmed harvests" text="Finished jobs that nobody confirms during the week are listed here on Monday." />
      )}

      {review.lastWeek.printers.length > 0 && (
        <Card title="Last week, closed" sub={`Week of ${dayLabel(review.lastWeek.week)}: jobs and idle time per printer`}>
          <IdleLine idle={review.lastWeek.idle} />
          <div className="overflow-x-auto border-t border-line">
            <table className="tbl min-w-[820px]">
              <thead>
                <tr>
                  <th>Printer</th><th className="!text-right">Finished</th><th className="!text-right">Failed</th><th className="!text-right">Ended unseen</th><th className="!text-right">Busy hours</th>
                  <th className="!text-right" title="A finished plate not yet confirmed or cleared">Waiting to harvest (h)</th>
                  <th className="!text-right" title="Free while the published plan still had work for it">Idle, work planned (h)</th>
                  <th className="!text-right" title="Free with no work on the published plan">Idle, nothing planned (h)</th>
                  <th className="!text-right" title="Share of working hours the app watched">Observed</th>
                </tr>
              </thead>
              <tbody>
                {review.lastWeek.printers.map((p) => (
                  <tr key={p.printerId}>
                    <td className="font-semibold">{p.printer}</td>
                    <td className="text-right tabular-nums">{p.done}</td>
                    <td className={`text-right tabular-nums ${p.failed ? "text-urgfg font-semibold" : ""}`}>{p.failed}</td>
                    <td className="text-right tabular-nums">{p.unknown}</td>
                    <td className="text-right tabular-nums">{p.busyHours}</td>
                    <td className="text-right tabular-nums">{p.idle?.waitingToHarvestHours ?? "–"}</td>
                    <td className="text-right tabular-nums">{p.idle?.idleWorkPlannedHours ?? "–"}</td>
                    <td className="text-right tabular-nums">{p.idle?.idleNothingPlannedHours ?? "–"}</td>
                    <td className="text-right tabular-nums text-mut">{p.idle?.observedPct != null ? `${p.idle.observedPct}%` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {sheet && <ConfirmModal sheet={sheet} badReasons={review.badReasons} onClose={() => setSheet(null)} onDone={(note) => { setSheet(null); onChanged(note); load(); }} />}
    </div>
  );
}
