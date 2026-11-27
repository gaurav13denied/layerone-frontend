"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { downloadText } from "../billing/shared";
import { panelFor } from "./panels";
import { ShareSection } from "./share";
import {
  DataTable, ErrorBanner, KpiRow, Notes, PRESETS, type PresetKey, type ReportData, type ReportIndex, Skeleton,
  addDays, longDay, mondayOf, presetRange,
} from "./ui";

const ICON: Record<string, string> = {
  digest: "inbox", production: "printer", orders: "orders", online: "bag", clients: "users", money: "bill", filament: "spool", delivery: "truck", "plan-accuracy": "plan",
};
const BLURB: Record<string, string> = {
  digest: "Printed vs plan, orders on time, billed and filament waste for one week",
  production: "Printer use, finished vs failed jobs and time waiting for harvest",
  orders: "Open orders, on-time delivery and order-to-delivery days",
  online: "Orders and revenue by channel, dispatch on time and shelf turns",
  clients: "Volume, order frequency, average order, days to pay and owed",
  money: "Billed, received, owed and overdue by client and by month",
  filament: "Kg used by line and location, waste, spend and ₹ per kg",
  delivery: "Days in transit by location, late parcels and returns",
  "plan-accuracy": "Planned vs printed per week, and what was carried over",
};
const MODULE_NAME: Record<string, string> = {
  orders: "Orders", online_orders: "Online orders", plan: "Weekly plan", printing: "Printing", filament: "Filament", delivery: "Stock & delivery", billing: "Billing",
};

type Tab = string; // a report key, or "share"

export default function ReportsView() {
  const { session } = useSession();
  const role = session.user.role;
  const enabled = session.tenant!.modules.includes("reports");
  const noAccess = role === "packer";

  const [index, setIndex] = useState<ReportIndex | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("digest");
  const [preset, setPreset] = useState<PresetKey>("last_30");
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  /** Any day of the digest's week; "" = the last completed week. */
  const [week, setWeek] = useState("");
  const [result, setResult] = useState<{ key: string; data: ReportData } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enabled || noAccess) return;
    api<ReportIndex>("/reports").then(setIndex).catch((e) => setError(e.message));
  }, [enabled, noAccess]);

  const today = index?.today ?? "";
  const range = !today ? null : preset === "custom" ? custom ?? presetRange("last_30", today) : presetRange(preset, today);
  const rangeBad = !!range && range.from > range.to;
  const query = tab === "digest" ? (week ? `?week=${week}` : "") : range ? `?from=${range.from}&to=${range.to}` : "";
  const requestKey = index && tab !== "share" && !rangeBad ? `/reports/${tab}${query}` : "";

  useEffect(() => {
    if (!requestKey) return;
    let live = true;
    api<ReportData>(requestKey)
      .then((data) => { if (live) { setResult({ key: requestKey, data }); setError(""); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [requestKey]);

  if (!enabled) {
    return (<><PageHeader title="Reports" /><p className="p-8 text-mut">Reports is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }
  if (noAccess) {
    return (
      <>
        <PageHeader title="Reports" />
        <main className="p-4 sm:p-6 w-full">
          <div className="card px-6 py-12 text-center max-w-xl mx-auto">
            <span className="grid place-items-center w-11 h-11 rounded-xl bg-s2 text-mut mx-auto mb-3"><Icon name="shield" size={20} /></span>
            <h2 className="font-semibold">Reports are not part of your role</h2>
            <p className="text-[13.5px] text-mut mt-1">Packers work from Stock &amp; delivery and Online orders. Ask the farm owner if you need a figure from a report.</p>
          </div>
        </main>
      </>
    );
  }

  const data = requestKey && result?.key === requestKey ? result.data : null;
  const loading = !!requestKey && !data && !error;
  const meta = index?.reports.find((r) => r.key === tab);
  const panel = data?.available ? panelFor(data) : null;
  const shownRange = data?.range ?? (tab === "digest" ? null : range);

  const pickPreset = (key: PresetKey) => {
    if (key === "custom" && range) setCustom(range);
    setPreset(key);
  };
  const shiftWeek = (n: number) => {
    const from = data?.range?.from;
    if (from) setWeek(addDays(from, 7 * n));
  };
  const exportCsv = async () => {
    if (!data?.range) return;
    setBusy(true);
    setError("");
    try {
      await downloadText(`${requestKey}${requestKey.includes("?") ? "&" : "?"}format=csv`, `${tab}-${data.range.from}-to-${data.range.to}.csv`, "text/csv;charset=utf-8");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const navItem = (key: Tab, label: string, icon: string, offPlan = false) => {
    const on = tab === key;
    return (
      <button key={key} type="button" role="tab" aria-selected={on} onClick={() => { setTab(key); setError(""); }}
        className={`flex items-center gap-2.5 rounded-lg px-3 h-9 text-[13.5px] whitespace-nowrap text-left transition-colors ${on ? "bg-pri/10 text-pri font-semibold" : "text-mut hover:bg-s2 hover:text-fg font-medium"}`}>
        <Icon name={icon} size={16} className="flex-none" />
        <span className="flex-1">{label}</span>
        {offPlan && <span className="hidden lg:inline text-[10.5px] uppercase tracking-wide text-dim">Off</span>}
      </button>
    );
  };

  return (
    <>
      <PageHeader title="Reports" sub={index ? `As of ${longDay(index.today)} · days cut in Indian time` : undefined} />
      <main className="p-4 sm:p-6 flex flex-col lg:flex-row gap-4 w-full items-start">
        {/* the nine reports, then sharing */}
        <nav className="card p-2 w-full lg:w-[230px] lg:sticky lg:top-[68px] flex-none" aria-label="Reports">
          <div role="tablist" aria-orientation="vertical" className="flex lg:flex-col gap-0.5 overflow-x-auto">
            <div role="presentation" className="lbl px-3 pt-2 pb-1.5 hidden lg:block">For the team</div>
            {(index?.reports ?? []).map((r) => navItem(r.key, r.name, ICON[r.key] ?? "chart", !r.available))}
            {!index && [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-9 w-32 lg:w-auto rounded-lg bg-s2 animate-pulse flex-none" />)}
            <div role="presentation" className="lbl px-3 pt-3 pb-1.5 hidden lg:block border-t border-line mt-2">For clients</div>
            {navItem("share", "Share with a client", "chat")}
          </div>
        </nav>

        <div className="flex-1 min-w-0 flex flex-col gap-4 w-full">
          {tab === "share" ? (
            index?.canShare ? <ShareSection /> : (
              <div className="card px-6 py-12 text-center">
                <span className="grid place-items-center w-11 h-11 rounded-xl bg-s2 text-mut mx-auto mb-3"><Icon name="shield" size={20} /></span>
                <h2 className="font-semibold">Sharing is for the owner, manager and accountant</h2>
                <p className="text-[13.5px] text-mut mt-1 max-w-md mx-auto">Your role can read every report here. Sending documents to clients and exporting files are done by the owner, a manager or the accountant.</p>
              </div>
            )
          ) : (
            <>
              {/* title + range */}
              <div className="card px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 basis-[240px]">
                  <h2 className="text-[16px] font-semibold tracking-tight">{meta?.name ?? "Reports"}</h2>
                  <p className="text-[12.5px] text-mut truncate">{BLURB[tab]}</p>
                </div>
                {tab === "digest" ? (
                  <div className="flex items-center gap-1.5" role="group" aria-label="Week">
                    <button className="btn btn-ghost btn-sm !px-2" onClick={() => shiftWeek(-1)} disabled={!data?.range} aria-label="Previous week"><Icon name="chev" size={15} className="rotate-180" /></button>
                    <span className="text-[13px] font-medium tabular-nums min-w-[168px] text-center">
                      {data?.range ? `${longDay(data.range.from)} – ${longDay(data.range.to)}` : "…"}
                    </span>
                    <button className="btn btn-ghost btn-sm !px-2" onClick={() => shiftWeek(1)} disabled={!data?.range || !today || addDays(data.range.from, 7) > mondayOf(today)} aria-label="Next week"><Icon name="chev" size={15} /></button>
                    {week && <button className="btn btn-sm" onClick={() => setWeek("")}>Last completed week</button>}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1" role="group" aria-label="Date range">
                      {PRESETS.map((p) => (
                        <button key={p.key} type="button" aria-pressed={preset === p.key} onClick={() => pickPreset(p.key)}
                          className={`h-[30px] px-2.5 rounded-md text-[12.5px] font-medium border transition-colors ${preset === p.key ? "border-pri bg-pri/10 text-pri" : "border-line text-mut hover:text-fg hover:bg-s2"}`}>{p.label}</button>
                      ))}
                    </div>
                    {preset === "custom" && custom && (
                      <div className="flex items-center gap-1.5">
                        <input type="date" className="inp !h-[30px] !w-[140px] !text-[13px]" aria-label="From" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
                        <span className="text-mut text-[13px]">to</span>
                        <input type="date" className="inp !h-[30px] !w-[140px] !text-[13px]" aria-label="To" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
                      </div>
                    )}
                  </div>
                )}
              </div>
              {shownRange && tab !== "digest" && (
                <div className="text-[12.5px] text-mut -mt-2 px-1 tabular-nums">{longDay(shownRange.from)} – {longDay(shownRange.to)}</div>
              )}

              {rangeBad && <ErrorBanner>The start date must be on or before the end date.</ErrorBanner>}
              {error && <ErrorBanner>{error}</ErrorBanner>}
              {loading && <Skeleton />}

              {data && !data.available && (
                <div className="card px-6 py-12 text-center">
                  <span className="pill mb-3">Not on your plan</span>
                  <h2 className="font-semibold">{MODULE_NAME[data.module ?? ""] ?? "This area"} is switched off for your farm</h2>
                  <p className="text-[13.5px] text-mut mt-1 max-w-md mx-auto">The {data.name} report is built from {MODULE_NAME[data.module ?? ""] ?? "that area"}&rsquo;s records, so there is nothing to show. Contact LayerOne support to add it.</p>
                </div>
              )}

              {data?.available && panel && data.table && (
                <>
                  <KpiRow items={panel.kpis} />
                  {panel.charts}
                  <DataTable
                    key={tab}
                    table={data.table}
                    empty={panel.empty}
                    action={index?.canExport ? (
                      <button className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={busy} title="Opens in Excel"><Icon name="arrow" size={15} className="rotate-90" />{busy ? "Preparing…" : "Download CSV"}</button>
                    ) : undefined}
                  />
                  <Notes notes={data.notes ?? []} />
                </>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
