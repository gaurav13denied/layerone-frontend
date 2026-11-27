"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";
import { Banner, Card, Empty, ErrorBox, Field, Skeleton, duration, filamentText, plural, type Profile, type ProfileRow, type Profiles } from "./ui";

interface Colour { colour: string; grams: string }

function ProfileModal({ row, data, onClose, onDone }: { row: ProfileRow; data: Profiles; onClose: () => void; onDone: () => void }) {
  // a variant without its own profile starts from the item-wide one
  const p: Profile | null = row.profile ?? row.inherited;
  const [colours, setColours] = useState<Colour[]>(() => (p?.multiColour ?? []).map((m) => ({ colour: m.colour, grams: String(m.grams) })));
  const [models, setModels] = useState<string[]>(() => p?.allowedModels ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const allModels = [...new Set([...data.models, ...models])];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    const material = str("material");
    const brand = str("brand");
    setBusy(true);
    setError("");
    try {
      await api("/plan/profiles", {
        method: "PUT",
        body: {
          itemId: row.itemId,
          variant: row.variant,
          piecesPerPlate: Number(f.get("piecesPerPlate")),
          minutesPerPlate: Math.round(Number(f.get("hours")) * 60 + Number(f.get("minutes"))),
          gramsPerPiece: Number(f.get("gramsPerPiece") || 0),
          filamentLine: { material, brand, colour: str("colour") },
          multiColour: colours.filter((c) => c.colour.trim() && Number(c.grams) > 0).map((c) => ({ material, brand, colour: c.colour.trim(), grams: Number(c.grams) })),
          needsAMS: f.get("needsAMS") === "on",
          allowedModels: models,
        },
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Print profile · ${row.item}${row.variant ? ` (${row.variant})` : ""}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {!row.profile && row.inherited && (
          <p className="text-[12.5px] text-mut rounded-lg bg-s2 px-3 py-2">Starts from the item&rsquo;s shared profile. Saving gives {row.variant} its own.</p>
        )}
        <div className="grid grid-cols-3 gap-3">
          <Field label="Pieces per plate">
            <input name="piecesPerPlate" type="number" min={1} step={1} required autoFocus defaultValue={p?.piecesPerPlate ?? ""} className="inp tabular-nums" />
          </Field>
          <Field label="Hours per plate">
            <input name="hours" type="number" min={0} step={1} required defaultValue={p ? Math.floor(p.minutesPerPlate / 60) : ""} className="inp tabular-nums" />
          </Field>
          <Field label="Minutes">
            <input name="minutes" type="number" min={0} max={59} step={1} required defaultValue={p ? p.minutesPerPlate % 60 : 0} className="inp tabular-nums" />
          </Field>
        </div>
        <p className="text-[12px] text-dim -mt-2">
          Start from the slicer estimate. {p && p.minutesSamples > 0
            ? `Now averaged from ${plural(p.minutesSamples, "real job")} (you typed ${duration(p.minutesPerPlateStart)}); typing a new time restarts the average.`
            : "After that it is averaged from real finished jobs."}
        </p>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Grams per piece" hint="All colours together. Feeds Filament.">
            <input name="gramsPerPiece" type="number" min={0} step="0.1" defaultValue={p?.gramsPerPiece || ""} className="inp tabular-nums" />
          </Field>
          <Field label="Colour" hint="e.g. Black">
            <input name="colour" maxLength={40} defaultValue={p?.filamentLine.colour ?? ""} className="inp" list="plan-colours" />
          </Field>
          <Field label="Material" hint="e.g. PLA">
            <input name="material" maxLength={40} defaultValue={p?.filamentLine.material ?? ""} className="inp" list="plan-materials" />
          </Field>
          <Field label="Brand" hint="e.g. PolyMax">
            <input name="brand" maxLength={40} defaultValue={p?.filamentLine.brand ?? ""} className="inp" list="plan-brands" />
          </Field>
        </div>
        <datalist id="plan-colours">{[...new Set(data.filamentLines.map((l) => l.colour))].map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="plan-materials">{[...new Set(data.filamentLines.map((l) => l.material))].map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="plan-brands">{[...new Set(data.filamentLines.map((l) => l.brand).filter(Boolean))].map((v) => <option key={v} value={v} />)}</datalist>
        <p className="text-[12px] text-dim -mt-2">Spell the filament as it is under Filament, so used and wasted grams are logged against that line.</p>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="lbl flex-1">Extra colours (AMS items)</span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setColours([...colours, { colour: "", grams: "" }])}><Icon name="plus" size={14} />Add colour</button>
          </div>
          {colours.map((c, i) => (
            <div key={i} className="flex gap-2">
              <input aria-label="Colour" placeholder="Colour" className="inp" value={c.colour} list="plan-colours" onChange={(e) => setColours(colours.map((x, k) => (k === i ? { ...x, colour: e.target.value } : x)))} />
              <input aria-label="Grams per piece" placeholder="Grams per piece" type="number" min={0} step="0.1" className="inp tabular-nums w-40" value={c.grams} onChange={(e) => setColours(colours.map((x, k) => (k === i ? { ...x, grams: e.target.value } : x)))} />
              <button type="button" aria-label="Remove colour" className="grid place-items-center w-9 h-9 flex-none rounded-lg text-mut hover:bg-s2 hover:text-fg" onClick={() => setColours(colours.filter((_, k) => k !== i))}><Icon name="x" size={16} /></button>
            </div>
          ))}
          {colours.length > 0 && <span className="text-[12px] text-dim">Grams of each extra colour in one piece. The rest of the grams per piece is the main colour.</span>}
        </div>

        <label className="flex items-center gap-2.5 text-[13.5px]">
          <input name="needsAMS" type="checkbox" defaultChecked={p?.needsAMS ?? false} className="w-4 h-4 accent-[var(--pri)]" />
          Needs AMS (multi-colour)
        </label>
        {allModels.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="lbl">Allowed printer models</span>
            <div className="flex flex-wrap gap-1.5">
              {allModels.map((m) => {
                const on = models.includes(m);
                return (
                  <button type="button" key={m} aria-pressed={on} onClick={() => setModels(on ? models.filter((x) => x !== m) : [...models, m])}
                    className={`h-8 px-3 rounded-lg text-[13px] font-medium border ${on ? "border-pri bg-pri/10 text-pri" : "border-line text-mut hover:text-fg"}`}>{m}</button>
                );
              })}
            </div>
            <span className="text-[12px] text-dim">{models.length ? "Only these models print it." : "None picked: any model may print it."}</span>
          </div>
        )}
        <ErrorBox text={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ProfilesPanel({ refreshKey, onChanged }: { refreshKey: number; onChanged: (note?: string) => void }) {
  const [data, setData] = useState<Profiles | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [edit, setEdit] = useState<ProfileRow | null>(null);
  const load = useCallback(() => {
    api<Profiles>("/plan/profiles").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  if (!data) return error ? <Banner text={error} /> : <Skeleton />;
  if (!data.rows.length) {
    return <Empty icon="layers" title="No catalog items yet" text="A print profile says how an item prints: pieces per plate, time, grams and filament. Add items to the catalog first."
      action={<Link href="/app/crm" className="btn btn-pri mt-1">Go to the item catalog</Link>} />;
  }
  const needle = q.trim().toLowerCase();
  const shown = data.rows.filter((r) => (!onlyMissing || (!r.profile && !r.inherited)) && (!needle || `${r.item} ${r.variant}`.toLowerCase().includes(needle)));

  return (
    <div className="flex flex-col gap-4">
      <Banner text={error} />
      <Card title="Item print profiles" sub={data.missing ? `${plural(data.missing, "item")} without a profile cannot be planned` : "Entered once per item, reused by the plan, harvest and Filament"}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input className="inp !h-[30px] !text-[13px] w-48" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
            <label className="flex items-center gap-1.5 text-[13px] text-mut whitespace-nowrap">
              <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} className="w-4 h-4 accent-[var(--pri)]" />No profile{data.missing ? ` · ${data.missing}` : ""}
            </label>
          </div>
        }>
        {shown.length === 0 ? (
          <p className="px-5 pb-5 text-[13px] text-dim">No items match.</p>
        ) : (
          <div className="overflow-x-auto border-t border-line">
            <table className="tbl min-w-[900px]">
              <thead>
                <tr><th>Item</th><th className="!text-right">Per plate</th><th className="!text-right">Time per plate</th><th className="!text-right">Grams</th><th>Filament</th><th>Printers</th>{data.canEdit && <th />}</tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const p = r.profile ?? r.inherited;
                  const missing = !p;
                  return (
                    <tr key={`${r.itemId}|${r.variant}`} className={missing ? "bg-att/5" : ""}>
                      <td>
                        <div className="font-semibold">{r.item}{r.variant && <span className="font-normal text-mut"> · {r.variant}</span>}</div>
                        {missing && <span className="pill pill-att mt-1">No profile</span>}
                        {!r.profile && r.inherited && <span className="text-[12px] text-dim">Uses the item&rsquo;s shared profile</span>}
                      </td>
                      {p ? (
                        <>
                          <td className="text-right tabular-nums">{p.piecesPerPlate}</td>
                          <td className="text-right tabular-nums whitespace-nowrap">
                            {duration(p.minutesPerPlate)}
                            <div className="text-[12px] text-dim">{p.minutesSamples ? `learned from ${plural(p.minutesSamples, "job")}` : "typed estimate"}</div>
                          </td>
                          <td className="text-right tabular-nums">{p.gramsPerPiece ? `${p.gramsPerPiece} g` : <span className="text-dim">–</span>}</td>
                          <td>
                            {filamentText(p.filamentLine) || <span className="text-dim">–</span>}
                            {p.multiColour.length > 0 && <div className="text-[12px] text-mut">+ {p.multiColour.map((m) => `${m.colour} ${m.grams} g`).join(", ")}</div>}
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {p.needsAMS && <span className="pill pill-info">Needs AMS</span>}
                              {p.allowedModels.map((m) => <span key={m} className="pill">{m}</span>)}
                              {!p.needsAMS && !p.allowedModels.length && <span className="text-[12.5px] text-mut">Any printer</span>}
                            </div>
                          </td>
                        </>
                      ) : (
                        <td colSpan={5} className="text-[13px] text-mut">The plan puts this item on Doesn&rsquo;t fit until its profile is entered.</td>
                      )}
                      {data.canEdit && (
                        <td className="text-right whitespace-nowrap">
                          <button className={`btn btn-sm ${missing ? "btn-pri" : "btn-ghost"}`} onClick={() => setEdit(r)}>
                            {missing ? <><Icon name="plus" size={14} />Add profile</> : "Edit"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {edit && <ProfileModal row={edit} data={data} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); onChanged("Print profile saved."); }} />}
    </div>
  );
}
