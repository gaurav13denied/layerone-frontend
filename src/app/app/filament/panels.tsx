"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { inr } from "@/lib/api";
import { Card, Empty, Sparkline, Swatch, kg, num, shortDate, smooth, type Bill, type BuyGroup, type BuyLocation, type Supplier, type Usage } from "./ui";

/* ---------- buy list ---------- */

function BuyGroupCard({ group }: { group: BuyGroup }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(group.message);
      setError("");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy. Select the message and copy it by hand.");
    }
  };
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-px bg-line border-t border-line">
      <div className="bg-s1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3">
          <span className="font-semibold text-[13.5px]">{group.supplierName ?? "No supplier yet"}</span>
          {group.supplierContact && <span className="text-[12.5px] text-mut">{group.supplierContact}</span>}
          {group.leadTimeDays !== null && <span className="pill">Delivery in {group.leadTimeDays} day{group.leadTimeDays === 1 ? "" : "s"}</span>}
          {!group.supplierName && <span className="text-[12.5px] text-mut">These lines have no confirmed bill yet, so the app does not know who sells them.</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="tbl min-w-[520px]">
            <thead><tr><th>Filament line</th><th className="!text-right">On hand</th><th className="!text-right">Days left</th><th className="!text-right">Buy</th><th className="!text-right">About</th></tr></thead>
            <tbody>
              {group.lines.map((l) => (
                <tr key={l.lineId}>
                  <td><span className="flex items-center gap-2 font-medium"><Swatch hex={l.colourHex} />{l.name}</span></td>
                  <td className="text-right tabular-nums">{kg(l.kgOnHand)}</td>
                  <td className="text-right tabular-nums">{l.daysLeft === null ? "–" : num(l.daysLeft, 0)}</td>
                  <td className="text-right tabular-nums"><b className="font-semibold">{kg(l.buyKg)}</b> <span className="text-mut">· {l.buySpools} spool{l.buySpools === 1 ? "" : "s"}</span></td>
                  <td className="text-right tabular-nums text-mut">{l.pricePerKgLatest ? inr(l.buyKg * l.pricePerKgLatest) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="bg-s1 p-5 flex flex-col gap-3 min-w-0">
        <div className="flex items-center gap-3">
          <span className="lbl flex-1">Message for the supplier</span>
          <span className="text-[12.5px] text-mut tabular-nums">{kg(group.totalKg)}{group.estimatedCost ? ` · about ${inr(group.estimatedCost)}` : ""}</span>
        </div>
        <pre className="flex-1 whitespace-pre-wrap break-words rounded-lg border border-line bg-s2/60 p-3 text-[12.5px] font-sans leading-relaxed select-all">{group.message}</pre>
        {error && <p role="alert" className="text-[12.5px] text-urgfg">{error}</p>}
        <button className={`btn btn-sm self-start ${copied ? "" : "btn-pri"}`} onClick={copy}>
          <Icon name={copied ? "check" : "chat"} size={14} />{copied ? "Copied" : "Copy message"}
        </button>
      </div>
    </div>
  );
}

export function BuyListPanel({ list, multiLocation, hasLines }: { list: BuyLocation[] | null; multiLocation: boolean; hasLines: boolean }) {
  if (!list) return <div className="h-48 rounded-[10px] bg-s3 animate-pulse" />;
  if (!list.length) {
    return <Empty icon="check" title="Nothing to buy" text={hasLines
      ? "Every line is above its buy point: next week's plan need, plus one week of average use, plus the safety %."
      : "Add your filament lines and their opening stock. Lines that run low will show up here with a message you can send to the supplier."} />;
  }
  return (
    <div className="flex flex-col gap-4">
      {list.map((loc) => (
        <Card key={loc.locationId}
          title={multiLocation ? loc.locationName : "Buy now"}
          sub={`${loc.groups.reduce((n, g) => n + g.lines.length, 0)} line${loc.groups.reduce((n, g) => n + g.lines.length, 0) === 1 ? "" : "s"} below the buy point · ${kg(loc.totalKg)} to order`}
          action={<span className="pill pill-urg">Buy {kg(loc.totalKg)}</span>}>
          {loc.groups.map((g) => <BuyGroupCard key={g.supplierId ?? "none"} group={g} />)}
        </Card>
      ))}
      <p className="text-[12px] text-dim">Buy rule: buy when kg on hand is below next week&rsquo;s plan need + one week of average use (last 4 weeks) + the line&rsquo;s safety %. Amounts are rounded up to whole spools. Shortfalls are bought, never moved between locations.</p>
    </div>
  );
}

/* ---------- purchases ---------- */

export function PurchasesPanel({ bills, multiLocation, canEdit, onNew, onOpen }: {
  bills: Bill[] | null; multiLocation: boolean; canEdit: boolean; onNew: () => void; onOpen: (b: Bill) => void;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "uploaded" | "confirmed">("all");
  if (!bills) return <div className="h-48 rounded-[10px] bg-s3 animate-pulse" />;
  if (!bills.length) {
    return <Empty icon="bill" title="No supplier bills yet" text="Enter each filament purchase from its bill. Confirming a bill adds the kg to stock and sets the latest price per kg."
      action={canEdit && <button className="btn btn-pri mt-2" onClick={onNew}><Icon name="plus" size={16} />Enter your first bill</button>} />;
  }
  const needle = q.trim().toLowerCase();
  const shown = bills.filter((b) => (status === "all" || b.status === status)
    && (!needle || [b.invoiceNo, b.supplierName, b.locationName, ...b.lines.map((l) => l.name)].some((v) => v.toLowerCase().includes(needle))));
  const waiting = bills.filter((b) => b.status === "uploaded").length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 p-1 rounded-lg bg-s1 border border-line">
          {([["all", `All · ${bills.length}`], ["uploaded", `Not confirmed · ${waiting}`], ["confirmed", "Confirmed"]] as const).map(([k, label]) => (
            <button key={k} onClick={() => setStatus(k)} aria-pressed={status === k}
              className={`h-7 px-3 rounded-md text-[12.5px] font-medium whitespace-nowrap ${status === k ? "bg-pri text-priink" : "text-mut hover:text-fg"}`}>{label}</button>
          ))}
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="inp sm:!w-72 sm:ml-auto" placeholder="Search invoice, supplier or filament" aria-label="Search bills" />
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl min-w-[760px]">
          <thead>
            <tr><th>Date</th><th>Invoice</th><th>Supplier</th>{multiLocation && <th>Location</th>}<th>Lines</th><th className="!text-right">Kg</th><th className="!text-right">Total</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {!shown.length && <tr><td colSpan={multiLocation ? 9 : 8} className="text-mut">No bills match.</td></tr>}
            {shown.map((b) => (
              <tr key={b.id} className="cursor-pointer" onClick={() => onOpen(b)}>
                <td className="whitespace-nowrap tabular-nums">{shortDate(b.date)}</td>
                <td><button className="font-mono text-[13px] font-medium hover:text-pri" onClick={(e) => { e.stopPropagation(); onOpen(b); }}>{b.invoiceNo}</button></td>
                <td>{b.supplierName}</td>
                {multiLocation && <td className="text-mut">{b.locationName}</td>}
                <td>
                  <span className="flex items-center gap-1.5">
                    {b.lines.slice(0, 5).map((l) => <Swatch key={l.lineId} hex={l.colourHex} />)}
                    <span className="text-mut text-[12.5px] truncate max-w-[220px]">{b.lines.length === 1 ? b.lines[0].name : `${b.lines.length} lines`}</span>
                  </span>
                </td>
                <td className="text-right tabular-nums">{num(b.kg)}</td>
                <td className="text-right tabular-nums font-medium">{inr(b.total)}</td>
                <td><span className={`pill ${b.status === "confirmed" ? "pill-ok" : "pill-att"}`}>{b.status === "confirmed" ? "Confirmed" : "Not confirmed"}</span></td>
                <td className="text-right text-mut"><Icon name="chev" size={16} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- usage ---------- */

function UsageChart({ days }: { days: Usage["days"] }) {
  const W = 700, H = 200, top = 14, bottom = 6;
  const peak = Math.max(...days.map((d) => Math.max(d.usedKg, d.wasteKg)), 0);
  const max = (peak || 1) * 1.15;
  const x = (i: number) => (i + 0.5) * (W / days.length);
  const y = (v: number) => top + (1 - v / max) * (H - top - bottom);
  const used = smooth(days.map((d, i) => [x(i), y(d.usedKg)]));
  const waste = smooth(days.map((d, i) => [x(i), y(d.wasteKg)]));
  const ticks = [0.25, 0.5, 0.75, 1].map((t) => (max / 1.15) * t);
  const step = Math.max(1, Math.ceil(days.length / 8));
  const label = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return (
    <div className="px-5 pb-4">
      <div className="relative h-[200px]" role="img" aria-label="Kg of filament used and wasted per day">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="filUsedFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--pri)" stopOpacity=".2" />
              <stop offset="1" stopColor="var(--pri)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
          {days.length > 1 && <path d={`${used} L${x(days.length - 1)},${H} L${x(0)},${H} Z`} fill="url(#filUsedFill)" />}
          <path d={used} fill="none" stroke="var(--pri)" strokeWidth="2.25" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={waste} fill="none" stroke="var(--att)" strokeWidth="1.75" strokeDasharray="5 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {peak > 0 && ticks.map((t) => (
          <span key={t} className="absolute left-0 -translate-y-1/2 text-[10.5px] text-dim tabular-nums bg-s1 pr-1.5" style={{ top: `${(y(t) / H) * 100}%` }}>{num(t, 1)}</span>
        ))}
        <div className="absolute inset-0 flex">
          {days.map((d, i) => (
            <div key={d.day} className="group relative flex-1">
              <div className="absolute inset-y-0 left-1/2 w-px bg-pri/25 opacity-0 group-hover:opacity-100" />
              <span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border-2 border-s1 bg-pri opacity-0 group-hover:opacity-100" style={{ top: `${(y(d.usedKg) / H) * 100}%` }} />
              <div className={`pointer-events-none absolute z-10 top-1 hidden group-hover:block rounded-lg border border-line bg-s1 shadow-[var(--shadow-lg)] px-3 py-2 text-[12px] whitespace-nowrap ${i > days.length / 2 ? "right-1/2" : "left-1/2"}`}>
                <div className="font-semibold">{label(d.day)}</div>
                <div className="text-pri tabular-nums font-medium">Used {kg(d.usedKg)}</div>
                <div className="text-attfg tabular-nums">Waste {kg(d.wasteKg)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex mt-2">
        {days.map((d, i) => (
          <span key={d.day} className="flex-1 text-center text-[11px] text-mut whitespace-nowrap overflow-visible">{i % step === 0 ? label(d.day) : ""}</span>
        ))}
      </div>
    </div>
  );
}

export function UsagePanel({ usage, range, onRange, multiLocation, error }: {
  usage: Usage | null; range: { from: string; to: string }; onRange: (r: { from: string; to: string }) => void; multiLocation: boolean; error: string;
}) {
  const hasData = !!usage && (usage.rows.length > 0 || usage.totals.spend > 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5"><span className="lbl">From</span>
          <input type="date" className="inp !w-40" value={range.from} max={range.to} onChange={(e) => e.target.value && onRange({ ...range, from: e.target.value })} /></label>
        <label className="flex flex-col gap-1.5"><span className="lbl">To</span>
          <input type="date" className="inp !w-40" value={range.to} min={range.from} onChange={(e) => e.target.value && onRange({ ...range, to: e.target.value })} /></label>
      </div>
      {error && <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg">{error}</div>}
      {!usage && !error && <div className="h-64 rounded-[10px] bg-s3 animate-pulse" />}
      {usage && !hasData && (
        <Empty icon="chart" title="No usage in this period" text="Used and wasted filament shows here as it is logged, with spend from confirmed supplier bills. Try a wider date range, or log usage from the Stock board." />
      )}
      {usage && hasData && (
        <>
          <Card title="Filament used per day" sub="Kg that left the spools, good prints against waste"
            action={
              <div className="flex items-center gap-4 text-[12px] text-mut">
                <span className="flex items-center gap-1.5"><i className="w-3 h-[3px] rounded bg-pri" />Used</span>
                <span className="flex items-center gap-1.5"><i className="w-3 border-t-2 border-dashed border-att" />Waste</span>
              </div>
            }>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border-y border-line mb-4">
              {[
                ["Used", kg(usage.totals.usedKg), "in good prints"],
                ["Wasted", kg(usage.totals.wasteKg), "failed prints and bad pieces"],
                ["Waste", `${num(usage.totals.wastePct, 1)}%`, "of everything that left the spool"],
                ["Spend", inr(usage.totals.spend), "confirmed bills, with GST"],
              ].map(([l, v, s]) => (
                <div key={l} className="bg-s1 px-5 py-3">
                  <div className="text-[12px] text-mut">{l}</div>
                  <div className="text-lg font-semibold tabular-nums leading-tight mt-0.5">{v}</div>
                  <div className="text-[11.5px] text-dim">{s}</div>
                </div>
              ))}
            </div>
            <UsageChart days={usage.days} />
          </Card>

          <div className="card overflow-x-auto">
            <table className="tbl min-w-[820px]">
              <thead>
                <tr><th>Filament line</th>{multiLocation && <th>Location</th>}<th className="!text-right">Used</th><th className="!text-right">Wasted</th><th>Waste %</th><th className="!text-right">Bought</th><th className="!text-right">Spend (before GST)</th><th>₹ per kg trend</th></tr>
              </thead>
              <tbody>
                {usage.rows.map((r) => {
                  const prices = r.priceTrend.map((p) => p.pricePerKg);
                  const last = prices[prices.length - 1];
                  const prev = prices[prices.length - 2];
                  return (
                    <tr key={r.lineId}>
                      <td><span className="flex items-center gap-2 font-medium"><Swatch hex={r.colourHex} />{r.name}</span></td>
                      {multiLocation && <td className="text-mut">{r.locationName}</td>}
                      <td className="text-right tabular-nums">{kg(r.usedKg)}</td>
                      <td className="text-right tabular-nums">{kg(r.wasteKg)}</td>
                      <td>
                        <div className="flex items-center gap-2 min-w-[110px]">
                          <div className="bar flex-1"><i style={{ width: `${Math.min(100, r.wastePct)}%`, background: "var(--att)" }} /></div>
                          <span className="text-[12.5px] tabular-nums w-11 text-right">{num(r.wastePct, 1)}%</span>
                        </div>
                      </td>
                      <td className="text-right tabular-nums">{r.boughtKg ? kg(r.boughtKg) : "–"}</td>
                      <td className="text-right tabular-nums">{r.spend ? inr(r.spend) : "–"}</td>
                      <td>
                        {last === undefined ? <span className="text-mut">No bills yet</span> : (
                          <span className="flex items-center gap-2" title={r.priceTrend.map((p) => `${shortDate(p.date)}: ${inr(p.pricePerKg)}`).join("\n")}>
                            <span className="tabular-nums font-medium">{inr(last)}</span>
                            {prev !== undefined && last !== prev && (
                              <span className={`text-[12px] tabular-nums ${last > prev ? "text-urgfg" : "text-okfg"}`}>{last > prev ? "▲" : "▼"} {inr(Math.abs(last - prev))}</span>
                            )}
                            <Sparkline values={prices} />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {multiLocation && usage.byLocation.length > 0 && (
            <div className="card overflow-x-auto">
              <table className="tbl min-w-[420px]">
                <thead><tr><th>Location</th><th className="!text-right">Used</th><th className="!text-right">Wasted</th><th className="!text-right">Waste %</th></tr></thead>
                <tbody>
                  {usage.byLocation.map((l) => (
                    <tr key={l.locationId}><td className="font-medium">{l.locationName}</td><td className="text-right tabular-nums">{kg(l.usedKg)}</td><td className="text-right tabular-nums">{kg(l.wasteKg)}</td><td className="text-right tabular-nums">{num(l.wastePct, 1)}%</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[12px] text-dim">Usage by item, client and printer will appear once print jobs log their own filament.</p>
        </>
      )}
    </div>
  );
}

/* ---------- suppliers ---------- */

export function SuppliersPanel({ suppliers, canEdit, onNew, onEdit }: {
  suppliers: Supplier[] | null; canEdit: boolean; onNew: () => void; onEdit: (s: Supplier) => void;
}) {
  if (!suppliers) return <div className="h-40 rounded-[10px] bg-s3 animate-pulse" />;
  if (!suppliers.length) {
    return <Empty icon="truck" title="No suppliers yet" text="Add who you buy filament from and how many days delivery takes. Supplier bills are entered against them."
      action={canEdit && <button className="btn btn-pri mt-2" onClick={onNew}><Icon name="plus" size={16} />Add your first supplier</button>} />;
  }
  return (
    <div className="card overflow-x-auto">
      <table className="tbl min-w-[560px]">
        <thead><tr><th>Supplier</th><th>Contact</th><th>Delivery takes</th><th>Status</th>{canEdit && <th />}</tr></thead>
        <tbody>
          {suppliers.map((s) => (
            <tr key={s.id} className={s.active ? "" : "opacity-55"}>
              <td className="font-semibold">{s.name}</td>
              <td className="text-mut">{s.contact || "–"}</td>
              <td className="tabular-nums">{s.leadTimeDays} day{s.leadTimeDays === 1 ? "" : "s"}</td>
              <td><span className={`pill ${s.active ? "pill-ok" : ""}`}>{s.active ? "Active" : "Archived"}</span></td>
              {canEdit && <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => onEdit(s)}>Edit</button></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
