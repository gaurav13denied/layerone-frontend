"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";

/** What the API says about this farm's own Google connection (backend/src/calendar). */
export interface GoogleStatus {
  available: boolean; connected: boolean; needsReconnect: boolean; note: string; calendarName: string;
  connectedAt: string | null; lastSyncAt: string | null; lastError: string; eventCount: number;
  ordersCalendarName: string; orderEventCount: number;
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function GoogleCard({ google, isOwner, canSync, reminderMinutes, onChange, onError }: {
  google: GoogleStatus; isOwner: boolean; canSync: boolean; reminderMinutes: number; onChange: () => void; onError: (m: string) => void;
}) {
  const [busy, setBusy] = useState<"" | "connect" | "sync" | "disconnect">("");

  const run = async (what: "sync" | "disconnect", path: string, method: "POST" | "DELETE") => {
    setBusy(what);
    try {
      await api(path, { method });
      onChange();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const connect = async () => {
    setBusy("connect");
    try {
      const { url } = await api<{ url: string }>("/calendar/google/start", { method: "POST" });
      window.location.assign(url); // Google's own sign-in page
    } catch (e) {
      onError((e as Error).message);
      setBusy("");
    }
  };

  const pill = google.connected ? ["pill-ok", "Connected"] : google.needsReconnect ? ["pill-att", "Sign in again"] : ["pill-info", google.available ? "Not connected" : "Not set up"];

  return (
    <section className="card p-5 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className="chip"><Icon name="bell" size={16} /></span>
        <h2 className="text-[14px] font-semibold tracking-tight flex-1 min-w-0">Google Calendar reminders</h2>
        <span className={`pill ${pill[0]}`}>{pill[1]}</span>
      </div>

      <p className="text-[13px] text-mut">{google.note}</p>

      {google.connected ? (
        <>
          <ul className="text-[12.5px] text-mut flex flex-col gap-1">
            <li>{reminderMinutes > 0 ? `Reminder ${reminderMinutes} minutes before each finish.` : "Reminders before a finish are switched off."}</li>
            <li className="tabular-nums">{google.lastSyncAt ? `Last checked ${when(google.lastSyncAt)}` : "Not checked yet"}</li>
          </ul>
          {google.lastError && <p role="alert" className="rounded-lg border border-att/40 bg-att/10 px-3 py-2 text-[12.5px] text-attfg">{google.lastError}. LayerOne tries again every minute.</p>}
          <details className="text-[12.5px] text-mut">
            <summary className="cursor-pointer font-medium text-fg">Add your team</summary>
            <ol className="mt-2 flex flex-col gap-1 list-decimal pl-4">
              <li>On a computer, open Google Calendar with the connected account.</li>
              <li>Next to <b className="font-semibold text-fg">{google.calendarName}</b>: ⋮ → Settings and sharing → share it with each person.</li>
              <li>The reminders LayerOne sets are for the connected account. Each other person turns on notifications for this calendar in their own Google Calendar settings.</li>
            </ol>
          </details>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a className="btn btn-ghost btn-sm mr-auto" href="https://calendar.google.com/calendar/r" target="_blank" rel="noreferrer"><Icon name="cal" size={15} />Open in Google Calendar</a>
            {canSync && <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run("sync", "/calendar/google/sync", "POST")}>{busy === "sync" ? "Updating…" : "Update now"}</button>}
            {isOwner && (
              <button className="btn btn-ghost btn-sm !text-urgfg" disabled={!!busy}
                onClick={() => { if (confirm("Disconnect Google Calendar? Events already in Google stay there and stop updating.")) run("disconnect", "/calendar/google", "DELETE"); }}>
                Disconnect
              </button>
            )}
          </div>
        </>
      ) : google.available ? (
        isOwner
          ? <button className="btn btn-pri self-start" disabled={!!busy} onClick={connect}><Icon name="plus" size={15} />{busy === "connect" ? "Opening Google…" : google.needsReconnect ? "Connect again" : "Connect Google Calendar"}</button>
          : <p className="text-[12.5px] text-mut">Only the owner can connect Google Calendar.</p>
      ) : null}
    </section>
  );
}
