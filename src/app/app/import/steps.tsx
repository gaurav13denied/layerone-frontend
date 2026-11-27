"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";

export interface Rec {
  rows: number[]; status: "new" | "duplicate" | "error"; title: string; detail: string;
  errors: { row: number; message: string }[]; warnings: string[];
}
export interface Preview {
  kind: "clients" | "items" | "orders";
  totals: { rows: number; records: number; new: number; duplicate: number; error: number };
  columns: string[]; ignoredColumns: string[]; exampleSkipped: number; canUpdate: boolean; records: Rec[];
}
export interface Result {
  kind: string; created: number; updated: number; skipped: number; failed: number;
  results: { rows: number[]; title: string; outcome: "created" | "updated" | "skipped" | "failed"; message: string }[];
}

const NOUN = { clients: ["client", "clients"], items: ["item", "items"], orders: ["order", "orders"] } as const;
const STATUS = {
  new: { label: "New", pill: "pill-ok" },
  duplicate: { label: "Already there", pill: "pill-att" },
  error: { label: "Needs fixing", pill: "pill-urg" },
};
const OUTCOME = {
  created: { label: "Added", pill: "pill-ok" },
  updated: { label: "Updated", pill: "pill-pri" },
  skipped: { label: "Skipped", pill: "" },
  failed: { label: "Not imported", pill: "pill-urg" },
};
/** Long lists are shown a page at a time. */
const PAGE = 100;

const rowsText = (rows: number[]) => (rows.length > 4 ? `${rows.slice(0, 4).join(", ")} +${rows.length - 4}` : rows.join(", "));

function Count({ icon, label, value, hint, tone }: { icon: string; label: string; value: number; hint: string; tone: "pri" | "ok" | "att" | "urg" }) {
  const chip = { pri: "bg-pri/10 text-pri", ok: "bg-ok/12 text-okfg", att: "bg-att/15 text-attfg", urg: "bg-urg/12 text-urgfg" }[tone];
  return (
    <div className="card p-4 flex flex-col gap-2.5 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className={`grid place-items-center w-8 h-8 rounded-lg flex-none ${chip}`}><Icon name={icon} size={16} /></span>
        <span className="text-[13px] font-medium text-mut truncate">{label}</span>
      </div>
      <div className="text-[26px] font-semibold leading-none tracking-tight tabular-nums">{value.toLocaleString("en-IN")}</div>
      <div className="text-[12px] text-mut truncate">{hint}</div>
    </div>
  );
}

function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string, number][] }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Show">
      {options.map(([key, label, n]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
          className={`h-[30px] px-2.5 rounded-md text-[12.5px] font-medium border tabular-nums ${value === key ? "border-pri bg-pri/10 text-pri" : "border-line text-mut hover:text-fg hover:bg-s2"}`}>
          {label} ({n})
        </button>
      ))}
    </div>
  );
}

export function PreviewStep({ preview, fileName, duplicates, onDuplicates, importing, onImport, onCancel }: {
  preview: Preview; fileName: string; duplicates: "skip" | "update"; onDuplicates: (v: "skip" | "update") => void;
  importing: boolean; onImport: () => void; onCancel: () => void;
}) {
  const t = preview.totals;
  const [show, setShow] = useState<"all" | Rec["status"]>(() => (t.error ? "error" : "all"));
  const [limit, setLimit] = useState(PAGE);
  const [one, many] = NOUN[preview.kind];
  const updating = preview.canUpdate && duplicates === "update" ? t.duplicate : 0;
  const willDo = t.new + updating;
  const list = preview.records.filter((r) => show === "all" || r.status === show);
  const label = [t.new ? `add ${t.new} ${t.new === 1 ? one : many}` : "", updating ? `update ${updating}` : ""].filter(Boolean).join(" and ");

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Count icon="inbox" label="Rows read" value={t.rows} hint={fileName} tone="pri" />
        <Count icon="plus" label={`New ${many}`} value={t.new} hint="ready to add" tone="ok" />
        <Count icon="layers" label="Already there" value={t.duplicate} hint={preview.canUpdate ? "skip or update" : "never added twice"} tone={t.duplicate ? "att" : "pri"} />
        <Count icon="x" label="Need fixing" value={t.error} hint={t.error ? "will not be imported" : "no problems found"} tone={t.error ? "urg" : "ok"} />
      </div>

      {(preview.ignoredColumns.length > 0 || preview.exampleSkipped > 0) && (
        <div className="card px-4 py-3 text-[13px] text-mut flex flex-col gap-1">
          {preview.ignoredColumns.length > 0 && <span>Columns not recognised, so ignored: <b className="text-fg font-medium">{preview.ignoredColumns.join(", ")}</b></span>}
          {preview.exampleSkipped > 0 && <span>The template&rsquo;s example row was left out.</span>}
        </div>
      )}

      <section className="card p-4 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[240px]">
          <h2 className="font-semibold text-[14px]">Nothing has been saved yet</h2>
          <p className="text-[13px] text-mut mt-0.5">
            {t.error ? "Rows that need fixing are left out. Fix them in your file and import it again later: what is already added is recognised." : "Check the list below, then import."}
          </p>
        </div>
        {preview.canUpdate && t.duplicate > 0 && (
          <fieldset className="flex flex-col gap-1 text-[13px]">
            <legend className="lbl mb-1">For {many} already there</legend>
            <label className="flex items-center gap-2"><input type="radio" name="dup" checked={duplicates === "skip"} onChange={() => onDuplicates("skip")} />Skip them</label>
            <label className="flex items-center gap-2"><input type="radio" name="dup" checked={duplicates === "update"} onChange={() => onDuplicates("update")} />Update them from filled cells (lists are added to)</label>
          </fieldset>
        )}
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={onCancel} disabled={importing}>Cancel</button>
          <button className="btn btn-pri" onClick={onImport} disabled={importing || willDo === 0}>
            <Icon name="check" size={16} />{importing ? "Importing… keep this page open" : willDo ? `Import: ${label}` : "Nothing to import"}
          </button>
        </div>
      </section>

      {t.records === 0 ? (
        <div className="card px-6 py-10 text-center text-[13.5px] text-mut">The file has no rows to import.</div>
      ) : (
        <section className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-line">
            <Chips value={show} onChange={(v) => { setShow(v); setLimit(PAGE); }}
              options={[["all", "All", t.records], ["new", "New", t.new], ["duplicate", "Already there", t.duplicate], ["error", "Need fixing", t.error]]} />
          </div>
          <div className="overflow-x-auto">
            <table className="tbl min-w-[640px]">
              <thead><tr><th>Row</th><th>Status</th><th>{one}</th><th className="w-full">Details</th></tr></thead>
              <tbody>
                {list.slice(0, limit).map((r) => (
                  <tr key={r.rows.join("-")}>
                    <td className="tabular-nums text-mut whitespace-nowrap align-top">{rowsText(r.rows)}</td>
                    <td className="align-top"><span className={`pill ${STATUS[r.status].pill}`}>{STATUS[r.status].label}</span></td>
                    <td className="font-medium align-top whitespace-nowrap">{r.title}</td>
                    <td className="align-top">
                      {r.status !== "error" && <div className="text-mut">{r.detail || "–"}</div>}
                      {r.errors.map((e, i) => <div key={i} className="text-urgfg">Row {e.row}: {e.message}</div>)}
                      {r.warnings.map((w) => <div key={w} className="text-attfg">{w}</div>)}
                    </td>
                  </tr>
                ))}
                {list.length === 0 && <tr><td colSpan={4} className="text-center text-mut !py-8">No rows in this group.</td></tr>}
              </tbody>
            </table>
          </div>
          {list.length > limit && (
            <div className="px-4 py-2.5 border-t border-line text-center">
              <button className="btn btn-ghost btn-sm" onClick={() => setLimit((n) => n + PAGE)}>Show more ({list.length - limit} left)</button>
            </div>
          )}
        </section>
      )}
    </>
  );
}

export function ResultStep({ result, onAgain, children }: { result: Result; onAgain: () => void; children: ReactNode }) {
  const [limit, setLimit] = useState(PAGE);
  // what needs attention comes first
  const rank = { failed: 0, skipped: 1, updated: 2, created: 3 };
  const list = [...result.results].sort((a, b) => rank[a.outcome] - rank[b.outcome] || a.rows[0] - b.rows[0]);
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Count icon="check" label="Added" value={result.created} hint="new records" tone="ok" />
        <Count icon="layers" label="Updated" value={result.updated} hint="from your file" tone="pri" />
        <Count icon="arrow" label="Skipped" value={result.skipped} hint="already there" tone="pri" />
        <Count icon="x" label="Not imported" value={result.failed} hint={result.failed ? "see the reasons below" : "none"} tone={result.failed ? "urg" : "ok"} />
      </div>
      <section className="card p-4 flex flex-wrap items-center gap-3" role="status">
        <div className="flex-1 min-w-[240px]">
          <h2 className="font-semibold text-[14px]">Import finished</h2>
          <p className="text-[13px] text-mut mt-0.5">
            {result.failed ? "Fix the rows below in your file and import it again: records already added will be skipped." : "Everything in the file is now in LayerOne."}
          </p>
        </div>
        <button className="btn btn-ghost" onClick={onAgain}>Import another file</button>
        {children}
      </section>
      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl min-w-[640px]">
            <thead><tr><th>Row</th><th>Result</th><th>Record</th><th className="w-full">Note</th></tr></thead>
            <tbody>
              {list.slice(0, limit).map((r) => (
                <tr key={r.rows.join("-")}>
                  <td className="tabular-nums text-mut whitespace-nowrap align-top">{rowsText(r.rows)}</td>
                  <td className="align-top"><span className={`pill ${OUTCOME[r.outcome].pill}`}>{OUTCOME[r.outcome].label}</span></td>
                  <td className="font-medium align-top whitespace-nowrap">{r.title}</td>
                  <td className={`align-top ${r.outcome === "failed" ? "text-urgfg" : "text-mut"}`}>{r.message || "–"}</td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={4} className="text-center text-mut !py-8">The file had no rows to import.</td></tr>}
            </tbody>
          </table>
        </div>
        {list.length > limit && (
          <div className="px-4 py-2.5 border-t border-line text-center">
            <button className="btn btn-ghost btn-sm" onClick={() => setLimit((n) => n + PAGE)}>Show more ({list.length - limit} left)</button>
          </div>
        )}
      </section>
    </>
  );
}
