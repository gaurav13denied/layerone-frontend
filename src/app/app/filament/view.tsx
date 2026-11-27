"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api, inr } from "@/lib/api";
import { useSession } from "@/lib/session";
import { BillModal, BillViewModal, CountModal, HistoryModal, LineModal, OpeningModal, SupplierModal, UsageModal } from "./modals";
import { BuyListPanel, PurchasesPanel, SuppliersPanel, UsagePanel } from "./panels";
import { Kpi, Swatch, isoDay, kg, num, shortDate, type Bill, type BuyLocation, type Line, type Overview, type Supplier, type Usage } from "./ui";

type Tab = "board" | "buy" | "purchases" | "usage" | "suppliers";
type Open =
  | { k: "line"; line?: Line }
  | { k: "opening" | "count" | "usage" | "history"; line: Line }
  | { k: "supplier"; supplier?: Supplier }
  | { k: "bill"; bill?: Bill }
  | { k: "billView"; bill: Bill }
  | null;

/** Days of stock the "days left" bar treats as full. */
const FULL_BAR_DAYS = 30;

function lineStatus(l: Line): { label: string; pill: string }[] {
  if (!l.active) return [{ label: "Archived", pill: "" }];
  const out: { label: string; pill: string }[] = [];
  if (l.buy) out.push({ label: `Buy ${kg(l.buyKg)}`, pill: "pill-urg" });
  if (!l.hasOpening && l.kgOnHand === 0) out.push({ label: "Needs opening stock", pill: "pill-info" });
  if (l.countMismatch) out.push({ label: "Count mismatch", pill: "pill-att" });
  if (l.countOverdue) out.push({ label: "Count overdue", pill: "pill-att" });
  return out.length ? out : [{ label: "OK", pill: "pill-ok" }];
}

function DaysLeft({ line }: { line: Line }) {
  if (line.daysLeft === null) return <span className="text-dim text-[12.5px]">No use yet</span>;
  const d = line.daysLeft;
  const color = line.buy || d < 7 ? "var(--urg)" : d < 14 ? "var(--att)" : "var(--ok)";
  return (
    <div className="flex items-center gap-2 min-w-[130px]" title={`${num(line.avgWeeklyUseKg)} kg used per week on average`}>
      <div className="bar flex-1"><i style={{ width: `${Math.min(100, (d / FULL_BAR_DAYS) * 100)}%`, background: color }} /></div>
      <span className="text-[12.5px] tabular-nums w-14 text-right">{num(d, 0)} day{Math.round(d) === 1 ? "" : "s"}</span>
    </div>
  );
}

function BoardTable({ lines, canEdit, onOpen }: { lines: Line[]; canEdit: boolean; onOpen: (o: Open) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="tbl min-w-[980px]">
        <thead>
          <tr>
            <th>Filament line</th><th className="!text-right">On hand</th><th className="!text-right">Spools</th><th>Days left</th>
            <th className="!text-right">Weekly use</th><th className="!text-right">Next week needs</th><th className="!text-right">Buy point</th><th>Status</th><th />
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id} className={l.active ? "" : "opacity-55"}>
              <td>
                <div className="flex items-center gap-2.5">
                  <Swatch hex={l.colourHex} size={14} />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{l.name}</div>
                    <div className="text-[12px] text-mut truncate">
                      {num(l.spoolKg)} kg spools · {l.pricePerKgLatest ? `${inr(l.pricePerKgLatest)} per kg` : "no bill yet"}
                      {l.lastCountAt ? ` · counted ${shortDate(l.lastCountAt)}` : ""}
                    </div>
                  </div>
                </div>
              </td>
              <td className={`text-right tabular-nums font-semibold ${l.kgOnHand < 0 ? "text-urgfg" : ""}`}>{kg(l.kgOnHand)}</td>
              <td className="text-right tabular-nums">{l.spools}</td>
              <td><DaysLeft line={l} /></td>
              <td className="text-right tabular-nums">{l.avgWeeklyUseKg ? kg(l.avgWeeklyUseKg) : <span className="text-dim">–</span>}</td>
              <td className="text-right tabular-nums">{l.planNeedKg ? kg(l.planNeedKg) : <span className="text-dim">–</span>}</td>
              <td className="text-right tabular-nums">{l.buyPointKg ? kg(l.buyPointKg) : <span className="text-dim">–</span>}</td>
              <td><div className="flex flex-wrap gap-1">{lineStatus(l).map((s) => <span key={s.label} className={`pill ${s.pill}`}>{s.label}</span>)}</div></td>
              <td>
                <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                  {canEdit && l.active && !l.hasOpening && <button className="btn btn-sm btn-pri" onClick={() => onOpen({ k: "opening", line: l })}>Opening stock</button>}
                  {canEdit && l.active && <button className="btn btn-sm btn-ghost" onClick={() => onOpen({ k: "count", line: l })}>Count</button>}
                  {canEdit && l.active && <button className="btn btn-sm btn-ghost" onClick={() => onOpen({ k: "usage", line: l })}>Log usage</button>}
                  <button aria-label={`Stock log for ${l.name}`} title="Stock log" className="grid place-items-center w-[30px] h-[30px] rounded-lg text-mut hover:bg-s2 hover:text-fg" onClick={() => onOpen({ k: "history", line: l })}><Icon name="clock" size={16} /></button>
                  {canEdit && <button aria-label={`Edit ${l.name}`} title="Edit line" className="grid place-items-center w-[30px] h-[30px] rounded-lg text-mut hover:bg-s2 hover:text-fg" onClick={() => onOpen({ k: "line", line: l })}><Icon name="gear" size={16} /></button>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StockBoard({ data, canEdit, onOpen }: { data: Overview; canEdit: boolean; onOpen: (o: Open) => void }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | "buy" | "count" | "archived">("all");

  if (!data.lines.length) {
    const steps = [
      ["spool", "Add your filament lines", "One per material, brand and colour, for example PolyMax PLA Black."],
      ["layers", "Enter opening stock", "Sealed spools, plus open spools as full, half or low. Done once."],
      ["bill", "Enter supplier bills", "Each confirmed bill adds kg to stock and sets the latest price."],
    ];
    return (
      <section className="card overflow-hidden">
        <div className="px-6 py-8 text-center flex flex-col items-center gap-3">
          <span className="grid place-items-center w-12 h-12 rounded-xl bg-pri/12 text-pri"><Icon name="spool" size={24} /></span>
          <h2 className="font-semibold text-lg">Set up your filament stock</h2>
          <p className="text-mut max-w-md text-[13.5px]">Three things are typed: opening stock, supplier bills and a count check every {data.settings.countDays} days. Kg on hand, days left and the buy list are worked out for you.</p>
          {canEdit && <button className="btn btn-pri mt-1" onClick={() => onOpen({ k: "line" })}><Icon name="plus" size={16} />Add your first filament line</button>}
        </div>
        <ol className="grid sm:grid-cols-3 gap-px bg-line border-t border-line">
          {steps.map(([icon, title, text], i) => (
            <li key={title} className="bg-s1 p-5 flex gap-3">
              <span className="grid place-items-center w-8 h-8 rounded-lg bg-pri/10 text-pri flex-none"><Icon name={icon} size={16} /></span>
              <div><div className="font-semibold text-[13.5px]">{i + 1}. {title}</div><div className="text-[12.5px] text-mut mt-0.5">{text}</div></div>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  const needle = q.trim().toLowerCase();
  const archived = data.lines.filter((l) => !l.active).length;
  const shown = data.lines.filter((l) =>
    (show === "archived" ? !l.active : l.active)
    && (show !== "buy" || l.buy)
    && (show !== "count" || l.countOverdue || l.countMismatch)
    && (!needle || [l.name, l.locationName].some((v) => v.toLowerCase().includes(needle))));
  // location names and filters appear only when the farm has more than one location
  const locations = data.locations.filter((loc) => loc.active || data.lines.some((l) => l.locationId === loc.id));
  const multi = locations.length > 1;
  const countDue = data.kpis.countOverdueLines + data.kpis.countMismatchLines;
  const filters: [typeof show, string][] = [["all", `All · ${data.kpis.lines}`], ["buy", `To buy · ${data.kpis.linesToBuy}`], ["count", `Count due · ${countDue}`]];
  if (archived) filters.push(["archived", `Archived · ${archived}`]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 p-1 rounded-lg bg-s1 border border-line overflow-x-auto">
          {filters.map(([k, label]) => (
            <button key={k} onClick={() => setShow(k)} aria-pressed={show === k}
              className={`h-7 px-3 rounded-md text-[12.5px] font-medium whitespace-nowrap ${show === k ? "bg-pri text-priink" : "text-mut hover:text-fg"}`}>{label}</button>
          ))}
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="inp sm:!w-72 sm:ml-auto" placeholder={multi ? "Search filament or location" : "Search filament"} aria-label="Search filament lines" />
      </div>

      {!shown.length && <div className="card px-5 py-8 text-center text-mut text-[13.5px]">No filament lines match.</div>}

      {multi ? locations.map((loc) => {
        const here = shown.filter((l) => l.locationId === loc.id);
        if (!here.length) return null;
        const toBuy = here.filter((l) => l.buy).length;
        return (
          <section key={loc.id} className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-line">
              <h2 className="text-[14px] font-semibold flex-1">{loc.name}{loc.city && loc.city !== loc.name ? <span className="text-mut font-normal"> · {loc.city}</span> : null}</h2>
              <span className="text-[12.5px] text-mut tabular-nums">{kg(here.reduce((s, l) => s + l.kgOnHand, 0))} on hand · {here.length} line{here.length === 1 ? "" : "s"}</span>
              {toBuy > 0 && <span className="pill pill-urg">{toBuy} to buy</span>}
            </div>
            <BoardTable lines={here} canEdit={canEdit} onOpen={onOpen} />
          </section>
        );
      }) : shown.length > 0 && (
        <section className="card overflow-hidden"><BoardTable lines={shown} canEdit={canEdit} onOpen={onOpen} /></section>
      )}
    </div>
  );
}

export default function FilamentView() {
  const { session } = useSession();
  const role = session.user.role;
  const enabled = session.tenant!.modules.includes("filament");
  const canView = role !== "packer";
  const canEdit = role === "tenant_admin" || role === "manager" || role === "operator";

  const [tab, setTab] = useState<Tab>("board");
  const [data, setData] = useState<Overview | null>(null);
  const [buyList, setBuyList] = useState<BuyLocation[] | null>(null);
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [usageError, setUsageError] = useState("");
  const [range, setRange] = useState(() => ({ from: isoDay(-29), to: isoDay() }));
  const [rev, setRev] = useState(0);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Open>(null);

  const load = useCallback(() => {
    const fail = (e: Error) => setError(e.message);
    api<Overview>("/filament").then((d) => { setData(d); setError(""); }).catch(fail);
    api<BuyLocation[]>("/filament/buy-list").then(setBuyList).catch(fail);
    api<Bill[]>("/filament/bills").then(setBills).catch(fail);
    api<Supplier[]>("/filament/suppliers").then(setSuppliers).catch(fail);
  }, []);
  useEffect(() => {
    if (enabled && canView) load();
  }, [enabled, canView, load]);
  useEffect(() => {
    if (!enabled || !canView || tab !== "usage") return;
    api<Usage>(`/filament/usage?from=${range.from}&to=${range.to}`)
      .then((u) => { setUsage(u); setUsageError(""); })
      .catch((e) => setUsageError(e.message));
  }, [enabled, canView, tab, range, rev]);

  const close = useCallback(() => setOpen(null), []);
  const done = () => { setOpen(null); setRev((r) => r + 1); load(); };

  if (!enabled) {
    return (<><PageHeader title="Filament" /><p className="p-8 text-mut">Filament is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }
  if (!canView) {
    return (<><PageHeader title="Filament" /><p className="p-8 text-mut">Your role does not include Filament. Ask your farm&rsquo;s admin if you need it.</p></>);
  }

  const k = data?.kpis;
  const multiLocation = (data?.locations.filter((l) => l.active).length ?? 0) > 1;
  const tabs: [Tab, string, number?][] = [
    ["board", "Stock board"],
    ["buy", "Buy list", k?.linesToBuy],
    ["purchases", "Purchases", k?.unconfirmedBills],
    ["usage", "Usage"],
    ["suppliers", "Suppliers"],
  ];
  const primary = !canEdit ? null
    : tab === "purchases" ? <button className="btn btn-pri btn-sm" onClick={() => setOpen({ k: "bill" })}><Icon name="plus" size={15} />New bill</button>
    : tab === "suppliers" ? <button className="btn btn-pri btn-sm" onClick={() => setOpen({ k: "supplier" })}><Icon name="plus" size={15} />Add supplier</button>
    : <button className="btn btn-pri btn-sm" onClick={() => setOpen({ k: "line" })}><Icon name="plus" size={15} />Add line</button>;

  return (
    <>
      <PageHeader title="Filament" sub={k ? `${k.lines} line${k.lines === 1 ? "" : "s"} · ${kg(k.kgOnHand)} on hand${multiLocation ? ` · ${data!.locations.filter((l) => l.active).length} locations` : ""}` : undefined}>
        {primary}
      </PageHeader>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        {error && <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg">{error}</div>}

        {!data ? (
          !error && (
            <div className="flex flex-col gap-4 animate-pulse" aria-busy="true">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-[10px] bg-s3" />)}</div>
              <div className="h-72 rounded-[10px] bg-s3" />
            </div>
          )
        ) : (
          <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              <Kpi icon="spool" label="Kg on hand" value={num(k!.kgOnHand, 1)} hint="kg">
                {k!.lines} line{k!.lines === 1 ? "" : "s"}{multiLocation ? ` across ${data.locations.filter((l) => l.active).length} locations` : ""}
              </Kpi>
              <Kpi icon="bag" label="Lines to buy" value={k!.linesToBuy} tone={k!.linesToBuy ? "urg" : "ok"} hint={k!.linesToBuy ? "below buy point" : "all stocked"}>
                {k!.countOverdueLines + k!.countMismatchLines > 0
                  ? `${k!.countOverdueLines + k!.countMismatchLines} line${k!.countOverdueLines + k!.countMismatchLines === 1 ? "" : "s"} due a count check`
                  : `Counts are up to date (every ${data.settings.countDays} days)`}
              </Kpi>
              <Kpi icon="chart" label="Waste this month" value={`${num(k!.wastePctThisMonth, 1)}%`} tone={k!.wastePctThisMonth > 10 ? "att" : "pri"}>
                {kg(k!.wasteKgThisMonth)} wasted of {kg(k!.usedKgThisMonth + k!.wasteKgThisMonth)} taken off spools
              </Kpi>
              <Kpi icon="bill" label="Spend this month" value={inr(k!.spendThisMonth)}>
                {k!.unconfirmedBills ? `${k!.unconfirmedBills} bill${k!.unconfirmedBills === 1 ? "" : "s"} waiting to be confirmed` : "From confirmed supplier bills"}
              </Kpi>
            </div>

            <div role="tablist" className="flex gap-1 p-1 rounded-lg bg-s1 border border-line w-max max-w-full overflow-x-auto">
              {tabs.map(([key, label, badge]) => (
                <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                  className={`h-8 px-3.5 rounded-md text-[13px] font-medium whitespace-nowrap flex items-center gap-2 ${tab === key ? "bg-s3 text-fg" : "text-mut hover:text-fg"}`}>
                  {label}
                  {!!badge && <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-semibold grid place-items-center tabular-nums ${key === "buy" ? "bg-urg/15 text-urgfg" : "bg-att/20 text-attfg"}`}>{badge}</span>}
                </button>
              ))}
            </div>

            {tab === "board" && <StockBoard data={data} canEdit={canEdit} onOpen={setOpen} />}
            {tab === "buy" && <BuyListPanel list={buyList} multiLocation={multiLocation} hasLines={data.lines.length > 0} />}
            {tab === "purchases" && <PurchasesPanel bills={bills} multiLocation={multiLocation} canEdit={canEdit} onNew={() => setOpen({ k: "bill" })} onOpen={(bill) => setOpen({ k: "billView", bill })} />}
            {tab === "usage" && <UsagePanel usage={usage} range={range} onRange={setRange} multiLocation={multiLocation} error={usageError} />}
            {tab === "suppliers" && <SuppliersPanel suppliers={suppliers} canEdit={canEdit} onNew={() => setOpen({ k: "supplier" })} onEdit={(supplier) => setOpen({ k: "supplier", supplier })} />}
          </>
        )}
      </main>

      {data && open?.k === "line" && <LineModal line={open.line} locations={data.locations} defaultSafetyPct={data.settings.safetyPct} onClose={close} onDone={done} />}
      {data && open?.k === "opening" && <OpeningModal line={open.line} fraction={data.settings.openSpoolFraction} onClose={close} onDone={done} />}
      {data && open?.k === "count" && <CountModal line={open.line} mismatchPct={data.settings.countMismatchPct} onClose={close} onDone={done} />}
      {open?.k === "usage" && <UsageModal line={open.line} onClose={close} onDone={done} />}
      {open?.k === "history" && <HistoryModal line={open.line} onClose={close} />}
      {open?.k === "supplier" && <SupplierModal supplier={open.supplier} onClose={close} onDone={done} />}
      {data && open?.k === "bill" && <BillModal bill={open.bill} lines={data.lines} locations={data.locations} suppliers={suppliers ?? []} onClose={close} onDone={done} />}
      {open?.k === "billView" && (
        <BillViewModal bill={open.bill} canEdit={canEdit} multiLocation={multiLocation} onClose={close} onDone={done}
          onEdit={() => setOpen({ k: "bill", bill: open.bill })} />
      )}
    </>
  );
}
