"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { GoogleCard, type GoogleStatus } from "./google-card";

/* ---------- API shapes (backend/src/calendar) ---------- */

type Kind = "finish" | "waiting" | "idle" | "failed" | "evening";
interface Ev {
  id: string; kind: Kind; printerId: string | null; printer: string; location: string; title: string; details: string[];
  start: string; end: string; day: string; time: string; finishAt: string | null; afterHours: boolean; note: string;
  jobName: string; percent: number | null; minutesLeft: number | null; minutesWaiting: number | null;
  paused: boolean; overdue: boolean; needsAttention: boolean; nextJob: { label: string; orderRef?: string; filament?: string } | null;
}
interface Row {
  printerId: string; printer: string; location: string; state: string; jobName: string; percent: number;
  opensMin: number; closesMin: number; fromMin: number | null; toMin: number | null; continues: boolean;
}
interface Settings { reminderMinutes: number; eventMinutes: number; eveningReminderAt: string; locations: string[] }
interface Loc { id: string; name: string; opensAt: string; closesAt: string; isDefault?: boolean; active?: boolean }
interface Feed { enabled: boolean; path: string | null; createdAt: string | null }
interface Data {
  now: string; today: string; tomorrow: string; nowMin: number; timeZone: string;
  events: Ev[]; timeline: Row[];
  counts: { printers: number; printing: number; paused: number; harvest: number; idle: number; failed: number; offline: number };
  kpis: { finishingToday: number; readyToHarvest: number; idleNow: number; failedNow: number; nextFinish: { printer: string; at: string; inMinutes: number } | null };
  settings: Settings; locations: Loc[]; multiLocation: boolean; nextJobsKnown: boolean;
  google: GoogleStatus; feed: Feed;
}

/** The address calendar apps read: the same API this page talks to. */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const REFRESH_MS = 30_000;

/** One colour per kind of event, from the theme tokens. */
const KIND: Record<Kind, { label: string; pill: string; colour: string; icon: string }> = {
  finish: { label: "Plate finishing", pill: "pill-pri", colour: "var(--pri)", icon: "clock" },
  waiting: { label: "Ready to harvest", pill: "pill-att", colour: "var(--att)", icon: "inbox" },
  idle: { label: "Idle", pill: "pill-ok", colour: "var(--ok)", icon: "printer" },
  failed: { label: "Failed", pill: "pill-urg", colour: "var(--urg)", icon: "x" },
  evening: { label: "Evening reminder", pill: "pill-info", colour: "var(--info)", icon: "bell" },
};
const STATE_COLOUR: Record<string, string> = { printing: "var(--pri)", paused: "var(--att)", harvest: "var(--att)" };
const STATE_LABEL: Record<string, string> = { printing: "Printing", paused: "Paused", harvest: "Ready to harvest", idle: "Idle", failed: "Failed", offline: "Offline" };

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (min: number) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
const span = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${pad(min % 60)}m` : `${min}m`);
/** "2026-11-27" -> "Fri, 27 Nov". The day is already in farm time, so it is formatted without any zone shift. */
const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Kpi({ icon, label, value, hint, tone = "pri" }: { icon: string; label: string; value: ReactNode; hint?: ReactNode; tone?: "pri" | "ok" | "att" | "urg" }) {
  const chip = { pri: "bg-pri/10 text-pri", ok: "bg-ok/12 text-okfg", att: "bg-att/15 text-attfg", urg: "bg-urg/12 text-urgfg" }[tone];
  return (
    <div className="card p-4 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className={`grid place-items-center w-8 h-8 rounded-lg ${chip}`}><Icon name={icon} size={16} /></span>
        <span className="text-[13px] font-medium text-mut truncate">{label}</span>
      </div>
      <div className="flex items-end gap-2 min-w-0">
        <span className="text-[26px] font-semibold leading-none tracking-tight tabular-nums whitespace-nowrap">{value}</span>
        {hint && <span className="text-[12.5px] text-mut pb-0.5 truncate">{hint}</span>}
      </div>
    </div>
  );
}

/* ---------- agenda ---------- */

function EventRow({ e, showLocation }: { e: Ev; showLocation: boolean }) {
  const k = KIND[e.kind];
  const sub: string[] = [];
  if (e.kind === "evening") sub.push(...e.details);
  else {
    if (e.jobName) sub.push(e.jobName);
    if (showLocation && e.location) sub.push(e.location);
    if (e.kind === "finish" && e.minutesLeft !== null && !e.overdue) sub.push(`${span(e.minutesLeft)} left`);
    if (e.kind === "idle") sub.push("Nothing running");
  }
  return (
    <li className="flex gap-3 px-4 sm:px-5 py-2.5 border-b border-line last:border-b-0">
      <div className="w-12 flex-none pt-0.5 text-[13px] font-semibold tabular-nums text-fg">{e.time}</div>
      <span className="w-[3px] flex-none self-stretch rounded-full" style={{ background: k.colour }} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-[13.5px]">{e.title}</span>
          <span className={`pill ${k.pill}`}>{e.paused ? "Paused" : k.label}</span>
        </div>
        {e.kind === "evening" ? (
          <ul className="mt-1 text-[12.5px] text-mut flex flex-col gap-0.5">{sub.map((l) => <li key={l}>{l}</li>)}</ul>
        ) : (
          sub.length > 0 && <div className="mt-0.5 text-[12.5px] text-mut truncate">{sub.join(" · ")}</div>
        )}
        {e.note && <div className={`mt-0.5 text-[12.5px] ${e.needsAttention ? (e.kind === "failed" ? "text-urgfg" : "text-attfg") : "text-infofg"}`}>{e.note}</div>}
      </div>
      {e.kind === "finish" && e.percent !== null && (
        <div className="w-24 flex-none hidden sm:flex flex-col gap-1.5 items-end pt-1">
          <span className="text-[12.5px] font-semibold tabular-nums">{e.percent}%</span>
          <div className="bar w-full"><i style={{ width: `${e.percent}%`, background: e.paused ? "var(--att)" : undefined }} /></div>
        </div>
      )}
      {e.kind === "waiting" && e.minutesWaiting !== null && (
        <div className="flex-none text-right pt-0.5">
          <div className="text-[13px] font-semibold tabular-nums text-attfg">{span(e.minutesWaiting)}</div>
          <div className="text-[11.5px] text-mut">waiting</div>
        </div>
      )}
    </li>
  );
}

function NowLine({ min }: { min: number }) {
  return (
    <li className="flex items-center gap-3 px-4 sm:px-5 py-1" aria-label={`Now, ${clock(min)}`}>
      <div className="w-12 flex-none text-[12px] font-semibold tabular-nums text-urgfg">{clock(min)}</div>
      <span className="w-2 h-2 rounded-full bg-urg flex-none -ml-[2.5px]" />
      <span className="h-px flex-1 bg-urg" />
      <span className="text-[11px] font-semibold uppercase tracking-wider text-urgfg">Now</span>
    </li>
  );
}

function Agenda({ data }: { data: Data }) {
  const days = [...new Set([data.today, ...data.events.map((e) => e.day)])].sort();
  const nowIso = data.now;
  return (
    <section className="card min-w-0">
      <div className="flex items-start gap-3 px-5 pt-4 pb-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-[14px] font-semibold tracking-tight">Agenda</h2>
          <p className="text-[12.5px] text-mut mt-0.5">Times are India time. After-hours finishes are shown at the next opening time.</p>
        </div>
        <div className="hidden md:flex flex-wrap justify-end gap-x-3 gap-y-1 text-[12px] text-mut">
          {(Object.keys(KIND) as Kind[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ background: KIND[k].colour }} />{KIND[k].label}</span>
          ))}
        </div>
      </div>
      {days.map((day) => {
        const list = data.events.filter((e) => e.day === day);
        const isToday = day === data.today;
        // today: what has already happened or is happening sits above the line
        const before = isToday ? list.filter((e) => e.start <= nowIso) : [];
        const after = isToday ? list.filter((e) => e.start > nowIso) : list;
        return (
          <div key={day} className="border-t border-line">
            <div className="flex items-center gap-2 px-5 py-2 bg-s2">
              <span className="text-[12.5px] font-semibold">{isToday ? "Today" : day === data.tomorrow ? "Tomorrow" : dayLabel(day)}</span>
              {(isToday || day === data.tomorrow) && <span className="text-[12px] text-mut">{dayLabel(day)}</span>}
              <span className="ml-auto text-[12px] text-mut tabular-nums">{list.length} event{list.length === 1 ? "" : "s"}</span>
            </div>
            <ul>
              {before.map((e) => <EventRow key={e.id} e={e} showLocation={data.multiLocation} />)}
              {isToday && <NowLine min={data.nowMin} />}
              {after.map((e) => <EventRow key={e.id} e={e} showLocation={data.multiLocation} />)}
              {isToday && !list.length && <li className="px-5 py-3 text-[13px] text-mut">Nothing else today.</li>}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/* ---------- today, per printer ---------- */

const pct = (min: number) => `${(min / 1440) * 100}%`;

function Timeline({ data }: { data: Data }) {
  return (
    <section className="card min-w-0">
      <div className="px-5 pt-4 pb-3">
        <h2 className="text-[14px] font-semibold tracking-tight">Today by printer</h2>
        <p className="text-[12.5px] text-mut mt-0.5">From now to each finish. The lighter band is working hours.</p>
      </div>
      <div className="px-5 pb-4 overflow-x-auto">
        <div className="min-w-[520px] flex flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <div className="w-28 flex-none" />
            <div className="relative flex-1 h-4 text-[11px] text-dim tabular-nums">
              {[0, 6, 12, 18, 24].map((h) => (
                <span key={h} className="absolute top-0" style={h === 24 ? { right: 0 } : { left: pct(h * 60), transform: h ? "translateX(-50%)" : undefined }}>{pad(h)}:00</span>
              ))}
            </div>
            <div className="w-24 flex-none" />
          </div>
          {data.timeline.map((r) => (
            <div key={r.printerId} className="flex items-center gap-3">
              <div className="w-28 flex-none text-[13px] font-medium truncate" title={r.printer}>{r.printer}</div>
              <div className="relative flex-1 h-5 rounded bg-s3 overflow-hidden" title={`${STATE_LABEL[r.state] ?? r.state}${r.jobName ? ` · ${r.jobName}` : ""}`}>
                {r.opensMin < r.closesMin && <span className="absolute inset-y-0 bg-s1" style={{ left: pct(r.opensMin), width: pct(r.closesMin - r.opensMin) }} />}
                {r.fromMin !== null && r.toMin !== null && r.toMin > r.fromMin && (
                  <span className="absolute inset-y-[3px] rounded-sm" style={{ left: pct(r.fromMin), width: pct(r.toMin - r.fromMin), background: STATE_COLOUR[r.state] ?? "var(--dim)", opacity: r.state === "harvest" ? 0.55 : 1 }} />
                )}
                <span className="absolute inset-y-0 w-px bg-urg" style={{ left: pct(data.nowMin) }} />
              </div>
              <div className="w-24 flex-none text-[12px] text-mut tabular-nums truncate">
                {r.state === "printing" || r.state === "paused"
                  ? r.continues ? "past midnight" : r.toMin !== null ? `to ${clock(r.toMin)}` : ""
                  : STATE_LABEL[r.state] ?? r.state}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- subscribe ---------- */

function Subscribe({ data, isOwner, onChange, onError }: { data: Data; isOwner: boolean; onChange: () => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = data.feed.path ? `${API_URL}${data.feed.path}` : "";
  const localOnly = /\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);

  const change = async (method: "POST" | "DELETE") => {
    setBusy(true);
    try {
      await api<Feed>("/calendar/feed-token", { method });
      onChange();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError("Could not copy. Select the link and copy it by hand.");
    }
  };

  return (
    <section className="card p-5 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className="chip"><Icon name="cal" size={16} /></span>
        <h2 className="text-[14px] font-semibold tracking-tight">Calendar link (view only)</h2>
      </div>
      {data.feed.enabled ? (
        <>
          <div className="flex gap-2">
            <input className="inp font-mono !text-[12.5px]" readOnly value={url} aria-label="Calendar link" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn btn-pri flex-none" onClick={copy}><Icon name={copied ? "check" : "layers"} size={15} />{copied ? "Copied" : "Copy"}</button>
          </div>
          <ol className="text-[12.5px] text-mut flex flex-col gap-1 list-decimal pl-4">
            <li>Google Calendar on a computer: Other calendars → + → <b className="font-semibold text-fg">From URL</b>, paste the link.</li>
            <li>iPhone: Settings → Calendar → Accounts → Add Account → Other → <b className="font-semibold text-fg">Add Subscribed Calendar</b>.</li>
          </ol>
          <p className="text-[12.5px] text-mut">Calendar apps re-read the link on their own schedule (Google can take several hours), so this page is always the most current. Google may not ring reminders for a calendar added by link: connect Google Calendar above for that. Anyone with the link can see the agenda.</p>
          {localOnly && <p className="rounded-lg border border-att/40 bg-att/10 px-3 py-2 text-[12.5px] text-attfg">This link points at this computer. Google and phones can only read it once LayerOne is hosted on a public address.</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {data.feed.createdAt && <span className="text-[12px] text-mut mr-auto">Link created {shortDate(data.feed.createdAt)}</span>}
            {isOwner && (
              <>
                <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Make a new link? The old link stops working at once, and everyone has to subscribe again.")) change("POST"); }}>New link</button>
                <button className="btn btn-ghost btn-sm !text-urgfg" disabled={busy} onClick={() => { if (confirm("Switch the calendar link off? Subscribed calendars stop updating.")) change("DELETE"); }}>Switch off</button>
              </>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="text-[13px] text-mut">Create one private link for the farm. The team adds it once in Google Calendar or on a phone and sees every plate finish there. For reminders that ring, use Google Calendar above.</p>
          {isOwner
            ? <button className="btn btn-pri self-start" disabled={busy} onClick={() => change("POST")}><Icon name="plus" size={15} />Create calendar link</button>
            : <p className="text-[12.5px] text-mut">Only the owner can create the link. Ask them to create it here.</p>}
        </>
      )}
    </section>
  );
}

/* ---------- settings ---------- */

function SettingsModal({ data, onClose, onSaved }: { data: Data; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locs, setLocs] = useState<string[]>(data.settings.locations);
  const choices = data.locations.filter((l) => l.active !== false || locs.includes(l.id));

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api<Settings>("/calendar/settings", {
        method: "PATCH",
        body: {
          reminderMinutes: Number(f.get("reminderMinutes")),
          eventMinutes: Number(f.get("eventMinutes")),
          eveningReminderAt: String(f.get("eveningReminderAt")),
          locations: locs,
        },
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const toggle = (id: string) => setLocs((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  return (
    <Modal title="Calendar settings" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="lbl">Remind before finish (min)</span>
            <input className="inp" name="reminderMinutes" type="number" min={0} max={120} step={1} required defaultValue={data.settings.reminderMinutes} />
            <span className="text-[12px] text-mut">0 for no reminder</span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="lbl">Event length (min)</span>
            <input className="inp" name="eventMinutes" type="number" min={5} max={120} step={1} required defaultValue={data.settings.eventMinutes} />
          </label>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Evening reminder time</span>
          <input className="inp" name="eveningReminderAt" type="time" required defaultValue={data.settings.eveningReminderAt} />
          <span className="text-[12px] text-mut">&quot;Start long runs before you leave&quot;, India time</span>
        </label>
        {data.multiLocation && (
          <fieldset className="flex flex-col gap-2">
            <legend className="lbl mb-2">Locations to include</legend>
            {choices.map((l) => (
              <label key={l.id} className="flex items-center gap-2.5 text-[13.5px]">
                <input type="checkbox" checked={locs.includes(l.id)} onChange={() => toggle(l.id)} />
                <span>{l.name}</span>
                <span className="text-mut text-[12.5px] tabular-nums">{l.opensAt}–{l.closesAt}</span>
              </label>
            ))}
            <span className="text-[12px] text-mut">{locs.length ? "Only the ticked locations are shown." : "None ticked: every location is shown."}</span>
          </fieldset>
        )}
        {error && <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-sm text-urgfg">{error}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- page ---------- */

export default function CalendarView() {
  const { session } = useSession();
  const role = session.user.role;
  const modules = session.tenant!.modules;
  const enabled = modules.includes("calendar") && modules.includes("printing");
  const canView = role === "tenant_admin" || role === "manager" || role === "operator";
  const canEdit = role === "tenant_admin" || role === "manager";

  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  const load = useCallback(() => {
    api<Data>("/calendar").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!enabled || !canView) return;
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [enabled, canView, load]);

  if (!enabled) {
    return (<><PageHeader title="Printer calendar" /><p className="p-8 text-mut">The printer calendar needs both Printing and Printer calendar switched on for your farm. Contact LayerOne support to add them.</p></>);
  }
  if (!canView) {
    return (<><PageHeader title="Printer calendar" /><p className="p-8 text-mut">Your role does not include the printer calendar. Ask the farm owner if you need it.</p></>);
  }

  const k = data?.kpis;
  const filtered = !!data && data.settings.locations.length > 0;

  return (
    <>
      <PageHeader title="Printer calendar" sub={data ? `${data.counts.printers} printer${data.counts.printers === 1 ? "" : "s"} · updates every 30 seconds` : undefined}>
        {canEdit && data && <button className="btn btn-ghost btn-sm" onClick={() => setSettingsOpen(true)}><Icon name="gear" size={15} />Settings</button>}
      </PageHeader>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        {error && <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>}
        {!data && !error && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[104px] rounded-[10px] bg-s1 animate-pulse" />)}</div>
            <div className="h-80 rounded-[10px] bg-s1 animate-pulse" />
          </>
        )}

        {data && k && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Kpi icon="clock" label="Finishing today" value={k.finishingToday} hint={`of ${data.counts.printing} printing`} />
              <Kpi icon="inbox" label="Ready to harvest now" value={k.readyToHarvest} tone={k.readyToHarvest ? "att" : "ok"} hint={k.readyToHarvest ? "waiting to be cleared" : "nothing waiting"} />
              <Kpi icon="printer" label="Idle now" value={k.idleNow} tone={k.failedNow ? "urg" : "ok"} hint={k.failedNow ? `${k.failedNow} failed` : data.counts.offline ? `${data.counts.offline} offline` : undefined} />
              <Kpi icon="arrow" label="Next finish in" value={k.nextFinish ? span(k.nextFinish.inMinutes) : "–"} hint={k.nextFinish ? k.nextFinish.printer : "nothing printing"} />
            </div>

            {data.counts.printers === 0 ? (
              <div className="card p-10 text-center">
                <span className="chip mx-auto !w-12 !h-12"><Icon name="cal" size={24} /></span>
                {filtered ? (
                  <>
                    <h3 className="font-semibold text-lg mt-4">No printers in the chosen locations</h3>
                    <p className="text-mut mt-1 max-w-md mx-auto">The calendar is set to show only some locations, and none of their printers are active.</p>
                    {canEdit && <button className="btn btn-pri mt-5" onClick={() => setSettingsOpen(true)}>Change locations</button>}
                  </>
                ) : (
                  <>
                    <h3 className="font-semibold text-lg mt-4">No printers yet</h3>
                    <p className="text-mut mt-1 max-w-md mx-auto">The calendar is built from your printers&apos; live status. Add a printer and every plate finish appears here on its own.</p>
                    <Link href="/app/printing" className="btn btn-pri mt-5"><Icon name="plus" size={15} />Add a printer</Link>
                  </>
                )}
              </div>
            ) : (
              <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-4 items-start">
                <div className="flex flex-col gap-4 min-w-0">
                  <Agenda data={data} />
                  <Timeline data={data} />
                </div>
                <div className="flex flex-col gap-4 min-w-0">
                  <GoogleCard google={data.google} isOwner={role === "tenant_admin"} canSync={canEdit} reminderMinutes={data.settings.reminderMinutes} onChange={load} onError={setError} />
                  <Subscribe data={data} isOwner={role === "tenant_admin"} onChange={load} onError={setError} />
                  {!data.nextJobsKnown && (
                    <section className="card p-5 text-[12.5px] text-mut">
                      <h2 className="text-[14px] font-semibold tracking-tight text-fg mb-1">What to print next</h2>
                      Events say &quot;next —&quot; for now. The next job per printer comes from the weekly plan, which is not built yet.
                    </section>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {settingsOpen && data && <SettingsModal data={data} onClose={() => setSettingsOpen(false)} onSaved={() => { setSettingsOpen(false); load(); }} />}
    </>
  );
}
