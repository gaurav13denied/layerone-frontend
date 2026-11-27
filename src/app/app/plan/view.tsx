"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { HarvestPanel, JobsPanel, LinkModal, ReviewPanel } from "./harvest";
import { ProfilesPanel } from "./profiles";
import { Banner, Kpi, dayLabel, plural, type FileNames, type HarvestBoard, type Overview } from "./ui";
import { WeekPanel } from "./week";

type Tab = "week" | "harvest" | "jobs" | "profiles" | "review";

export default function PlanView() {
  const { session } = useSession();
  const role = session.user.role;
  const modules = session.tenant!.modules;
  const planOn = modules.includes("plan");
  const printingOn = modules.includes("printing");
  // Spec roles: owner and manager edit the plan; operators view it and do the harvest; packers and accountants have neither.
  const canView = role === "tenant_admin" || role === "manager" || role === "operator";
  const canEdit = role === "tenant_admin" || role === "manager";
  const canHarvest = canView && printingOn;

  const [tab, setTab] = useState<Tab>("week");
  const [week, setWeek] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [board, setBoard] = useState<HarvestBoard | null>(null);
  const [names, setNames] = useState<FileNames | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [naming, setNaming] = useState("");

  const load = useCallback(() => {
    api<Overview>(`/plan${week ? `?week=${week}` : ""}`).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
    if (printingOn) {
      api<HarvestBoard>("/printing/harvest").then(setBoard).catch((e) => setError(e.message));
      api<FileNames>("/printing/file-names").then(setNames).catch((e) => setError(e.message));
    }
  }, [week, printingOn]);
  useEffect(() => {
    if (!planOn || !canView) return;
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [planOn, canView, load]);

  /** After any change: reload this screen's data and tell the tab panels to reload theirs. */
  const changed = (text?: string) => {
    setNote(text ?? "");
    setRefreshKey((k) => k + 1);
    load();
  };
  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await run();
      changed(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!planOn) {
    return (<><PageHeader title="Weekly plan" /><p className="p-8 text-mut">Weekly plan is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }
  if (!canView) {
    return (<><PageHeader title="Weekly plan" /><p className="p-8 text-mut">Your role does not include the weekly plan. Ask your farm&rsquo;s admin if you need it.</p></>);
  }

  const k = data?.kpis;
  const waiting = board ? board.ready.length + board.unconfirmed.length : (k?.unconfirmedHarvests ?? 0);
  const tabs: [Tab, string, number?][] = [
    ["week", "This week"],
    ["harvest", "Harvest", waiting],
    ["jobs", "Jobs", names?.names.length],
    ["profiles", "Profiles", data?.setup.itemsWithoutProfile],
    ["review", "Review"],
  ];
  const namingRow = names?.names.find((n) => n.jobName.trim().toLowerCase() === naming.trim().toLowerCase());
  const printingOff = <p className="card p-6 text-[13.5px] text-mut">Printing is switched off for your farm, so there are no jobs or harvests to show. Contact LayerOne support to add it.</p>;

  return (
    <>
      <PageHeader title="Weekly plan"
        sub={data ? `${dayLabel(data.week)} – ${dayLabel(data.weekEnd)} · ${plural(data.printers.length, "printer")}${data.showing ? ` · ${data.showing === "draft" ? "draft" : "published"}` : ""}` : undefined} />

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        <Banner text={error} />
        {note && (
          <div role="status" className="rounded-lg border border-ok/40 bg-ok/10 px-3 py-2 text-[13px] text-okfg flex items-center gap-3">
            <span className="flex-1">{note}</span>
            <button className="font-medium hover:underline" onClick={() => setNote("")}>Dismiss</button>
          </div>
        )}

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
              <Kpi icon="chart" label="Capacity used" value={`${Math.round(k!.capacityUsedPct)}%`} tone={k!.capacityUsedPct > 95 ? "att" : "pri"}
                hint={data.showing ? (data.showing === "draft" ? "draft plan" : "published plan") : "no plan yet"}>
                {data.showing ? `${k!.printedPieces} of ${k!.plannedPieces} planned pieces printed` : "Printer hours the plan fills"}
              </Kpi>
              <Kpi icon="clock" label="Orders at risk" value={k!.atRisk} tone={k!.atRisk ? "urg" : "ok"} hint={k!.atRisk ? "won't make the due date" : "all on time"}>
                From due date, delivery days and packing buffer
              </Kpi>
              <Kpi icon="inbox" label="Doesn't fit" value={k!.notFit} tone={k!.notFit ? "att" : "ok"} hint={k!.notFit ? "left over" : "everything placed"}>
                {data.setup.itemsWithoutProfile ? `${plural(data.setup.itemsWithoutProfile, "item")} need a print profile` : "Each comes with a suggested fix"}
              </Kpi>
              <Kpi icon="printer" label="Unconfirmed harvests" value={waiting} tone={waiting ? "att" : "ok"} hint={waiting ? "to confirm" : "all confirmed"}>
                {names?.names.length ? `${plural(names.names.length, "new file name")} to link` : "Good and bad pieces confirmed at the plate"}
              </Kpi>
            </div>

            <div role="tablist" className="flex gap-1 p-1 rounded-lg bg-s1 border border-line w-max max-w-full overflow-x-auto">
              {tabs.map(([key, label, badge]) => (
                <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                  className={`h-8 px-3.5 rounded-md text-[13px] font-medium whitespace-nowrap flex items-center gap-2 ${tab === key ? "bg-s3 text-fg" : "text-mut hover:text-fg"}`}>
                  {label}
                  {!!badge && <span className="min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-semibold grid place-items-center tabular-nums bg-att/20 text-attfg">{badge}</span>}
                </button>
              ))}
            </div>

            {tab === "week" && (
              <WeekPanel data={{ ...data, canEdit: data.canEdit && canEdit }} actions={{
                busy,
                generate: () => void act(() => api("/plan/generate", { method: "POST", body: week ? { week } : {} }), "Draft plan made. Adjust it, then publish."),
                publish: (id) => void act(() => api(`/plan/weeks/${id}/publish`, { method: "POST" }), "Plan published. Each printer's list is live."),
                discard: (id) => void act(() => api(`/plan/weeks/${id}`, { method: "DELETE" }), "Draft discarded."),
                changeRow: async (id, change) => {
                  try {
                    await api(`/plan/rows/${id}`, { method: "PATCH", body: change });
                    changed();
                    return "";
                  } catch (e) {
                    if (Object.keys(change).length === 1 && "locked" in change) setError((e as Error).message);
                    return (e as Error).message;
                  }
                },
                setWeek: (w) => { setData(null); setNote(""); setWeek(w); },
                openProfiles: () => setTab("profiles"),
              }} />
            )}
            {tab === "harvest" && (printingOn ? <HarvestPanel board={board} canHarvest={canHarvest} onChanged={changed} onName={setNaming} /> : printingOff)}
            {tab === "jobs" && (printingOn ? <JobsPanel names={names} refreshKey={refreshKey} canHarvest={canHarvest} onName={setNaming} /> : printingOff)}
            {tab === "profiles" && <ProfilesPanel refreshKey={refreshKey} onChanged={changed} />}
            {tab === "review" && (printingOn ? <ReviewPanel refreshKey={refreshKey} canHarvest={canHarvest} onChanged={changed} onName={setNaming} /> : printingOff)}
          </>
        )}
      </main>

      {namingRow && names && (
        <LinkModal name={namingRow} catalog={names.catalog} canAddItem={canEdit} onClose={() => setNaming("")}
          onDone={() => { setNaming(""); changed("File name linked. Every job with this name now counts toward that item."); }} />
      )}
    </>
  );
}
