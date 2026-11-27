"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { GoogleCard, type GoogleStatus } from "./google-card";

/* The one place for everything about the farm's calendar (backend/src/calendar). */

interface CalendarSettings { reminderMinutes: number; eventMinutes: number; eveningReminderAt: string; locations: string[]; showOrders: boolean }
interface Loc { id: string; name: string; opensAt: string; closesAt: string; active?: boolean }
interface Feed { enabled: boolean; path: string | null; createdAt: string | null }
interface Data { settings: CalendarSettings; locations: Loc[]; multiLocation: boolean; google: GoogleStatus; feed: Feed }

/** The address calendar apps read: the same API this page talks to. */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function WhatToShow({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [orders, setOrders] = useState(data.settings.showOrders);
  const [locs, setLocs] = useState<string[]>(data.settings.locations);
  const choices = data.locations.filter((l) => l.active !== false || locs.includes(l.id));
  const toggle = (id: string) => setLocs((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await api("/calendar/settings", {
        method: "PATCH",
        body: {
          showOrders: orders,
          reminderMinutes: Number(f.get("reminderMinutes")),
          eventMinutes: Number(f.get("eventMinutes")),
          eveningReminderAt: String(f.get("eveningReminderAt")),
          locations: locs,
        },
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} onChange={() => setSaved(false)} className="card p-5 flex flex-col gap-4">
      <div>
        <h2 className="font-semibold text-[14px]">What the calendar shows</h2>
        <p className="text-[13px] text-mut mt-0.5">Used by the Calendar screen and by Google Calendar.</p>
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-line p-3">
        <input type="checkbox" className="mt-1" checked={orders} onChange={(e) => setOrders(e.target.checked)} />
        <span className="min-w-0">
          <span className="block text-[13.5px] font-semibold">Show orders received</span>
          <span className="block text-[12.5px] text-mut">Every order on the day it arrived: from WhatsApp, added here, or from an online channel. No prices are shown. In Google they go to a separate &quot;{data.google.ordersCalendarName}&quot; calendar.</span>
        </span>
      </label>

      <div className="grid sm:grid-cols-3 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Remind before print finish (min)</span>
          <input className="inp" name="reminderMinutes" type="number" min={0} max={120} step={1} required defaultValue={data.settings.reminderMinutes} />
          <span className="text-[12px] text-mut">0 for no reminder</span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Finish event length (min)</span>
          <input className="inp" name="eventMinutes" type="number" min={5} max={120} step={1} required defaultValue={data.settings.eventMinutes} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Evening reminder time</span>
          <input className="inp" name="eveningReminderAt" type="time" required defaultValue={data.settings.eveningReminderAt} />
          <span className="text-[12px] text-mut">&quot;Start long runs before you leave&quot;, India time</span>
        </label>
      </div>

      {data.multiLocation && (
        <fieldset className="flex flex-col gap-2">
          <legend className="lbl mb-2">Printer locations to include</legend>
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
      <div className="flex items-center gap-3">
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {saved && <span role="status" className="text-[13px] text-okfg">Saved{data.google.connected ? ". Google updates within a minute or so." : "."}</span>}
      </div>
    </form>
  );
}

function CalendarLink({ data, isOwner, onChange, onError }: { data: Data; isOwner: boolean; onChange: () => void; onError: (m: string) => void }) {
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
        <h2 className="text-[14px] font-semibold tracking-tight">Calendar link (printer finishes, view only)</h2>
      </div>
      {data.feed.enabled ? (
        <>
          <div className="flex gap-2">
            <input className="inp font-mono !text-[12.5px]" readOnly value={url} aria-label="Calendar link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-pri flex-none" onClick={copy}><Icon name={copied ? "check" : "layers"} size={15} />{copied ? "Copied" : "Copy"}</button>
          </div>
          <ol className="text-[12.5px] text-mut flex flex-col gap-1 list-decimal pl-4">
            <li>Google Calendar on a computer: Other calendars → + → <b className="font-semibold text-fg">From URL</b>, paste the link.</li>
            <li>iPhone: Settings → Calendar → Accounts → Add Account → Other → <b className="font-semibold text-fg">Add Subscribed Calendar</b>.</li>
          </ol>
          <p className="text-[12.5px] text-mut">Calendar apps re-read the link on their own schedule (Google can take several hours). Google may not ring reminders for a calendar added by link: connect Google Calendar for that. Orders are never in this link. Anyone with the link can see the printer agenda.</p>
          {localOnly && <p className="rounded-lg border border-att/40 bg-att/10 px-3 py-2 text-[12.5px] text-attfg">This link points at this computer. Google and phones can only read it once LayerOne is hosted on a public address.</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {data.feed.createdAt && <span className="text-[12px] text-mut mr-auto">Link created {shortDate(data.feed.createdAt)}</span>}
            {isOwner && (
              <>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Make a new link? The old link stops working at once, and everyone has to subscribe again.")) change("POST"); }}>New link</button>
                <button type="button" className="btn btn-ghost btn-sm !text-urgfg" disabled={busy} onClick={() => { if (confirm("Switch the calendar link off? Subscribed calendars stop updating.")) change("DELETE"); }}>Switch off</button>
              </>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="text-[13px] text-mut">One private link for the farm, for people who only want to look. For reminders that ring, use Google Calendar.</p>
          {isOwner
            ? <button type="button" className="btn btn-ghost self-start" disabled={busy} onClick={() => change("POST")}><Icon name="plus" size={15} />Create calendar link</button>
            : <p className="text-[12.5px] text-mut">Only the owner can create the link.</p>}
        </>
      )}
    </section>
  );
}

export function CalendarTab() {
  const { session } = useSession();
  const isOwner = session.user.role === "tenant_admin";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<Data>("/calendar").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="flex flex-col gap-4">
      {error && <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>}
      {!data && !error && <div className="h-64 rounded-[10px] bg-s1 animate-pulse" />}
      {data && (
        <div className="grid xl:grid-cols-2 gap-4 items-start">
          <WhatToShow data={data} onSaved={load} />
          <div className="flex flex-col gap-4 min-w-0">
            <GoogleCard google={data.google} isOwner={isOwner} canSync reminderMinutes={data.settings.reminderMinutes} onChange={load} onError={setError} />
            <CalendarLink data={data} isOwner={isOwner} onChange={load} onError={setError} />
          </div>
        </div>
      )}
    </div>
  );
}
