"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Banner, Empty, MessageBox, fmtStamp, type ClientLite, type Share } from "../orders/shared";
import { UNMATCHED_LABEL, type Unmatched } from "./types";

type State = "open" | "closed";

function Card({ u, clients, onChanged, onOpenDraft }: {
  u: Unmatched; clients: ClientLite[]; onChanged: () => void; onOpenDraft: (draftId: string) => void;
}) {
  const [clientId, setClientId] = useState(u.clientId ?? "");
  const [share, setShare] = useState<(Share & { ref: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const open = u.state === "open";
  const label = UNMATCHED_LABEL[u.reason] ?? { label: u.reason, pill: "" };
  const askStatus = u.reason === "status" || (u.reason === "no_client" && /^\s*#status/i.test(u.text));

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const makeDraft = () => run(async () => {
    const res = await api<{ outcome: string; message: string; draftId: string | null }>(`/whatsapp/unmatched/${u.id}/draft`, { method: "POST", body: { clientId: clientId || undefined } });
    if (res.draftId) { onChanged(); onOpenDraft(res.draftId); }
    else { setNote(res.message); onChanged(); }
  });
  const dismiss = () => run(async () => { await api(`/whatsapp/unmatched/${u.id}/dismiss`, { method: "POST" }); onChanged(); });
  const showStatus = () => run(async () => {
    const res = await api<{ outcome: string; message: string; share?: Share & { ref: string } }>(`/whatsapp/unmatched/${u.id}/status${clientId ? `?clientId=${clientId}` : ""}`);
    if (res.share) setShare(res.share);
    else setNote(res.message);
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(u.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <li className="card p-4 flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`pill ${label.pill}`}>{label.label}</span>
        {!open && <span className="pill">{u.state === "dismissed" ? "Dismissed" : "Turned into a draft"}</span>}
        <span className="text-[13px] font-medium truncate">{u.senderName || (u.senderPhone ? `+${u.senderPhone}` : "Unknown sender")}</span>
        <span className="text-[12px] text-mut">{u.viaShared ? "shared LayerOne number" : "your number"}</span>
        <span className="text-[11.5px] text-dim tabular-nums ml-auto">{fmtStamp(u.receivedAt)}</span>
      </div>
      <p className="text-[13px] text-mut">{u.detail}</p>
      <div className="grid gap-2 md:grid-cols-2">
        <div className="min-w-0">
          <div className="lbl mb-1">Message</div>
          <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed rounded-lg border border-line bg-s2/60 px-3 py-2.5 max-h-48 overflow-y-auto">{u.text}</pre>
        </div>
        {u.quotedText && (
          <div className="min-w-0">
            <div className="lbl mb-1">It replied to</div>
            <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed rounded-lg border border-line bg-s2/60 px-3 py-2.5 max-h-48 overflow-y-auto">{u.quotedText}</pre>
          </div>
        )}
      </div>
      <Banner text={error} />
      <Banner tone="att" text={note} />
      {share && <MessageBox share={share} />}
      <div className="flex flex-wrap items-center gap-2">
        {open && (u.canDraft || askStatus) && (
          <select className="inp !h-8 !py-0 !w-52" aria-label="Client" value={clientId} onChange={(e) => { setClientId(e.target.value); setShare(null); }}>
            <option value="">{askStatus ? "Client named in the message" : "Pick the client"}</option>
            {clients.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        {open && u.canDraft && !askStatus && <button type="button" className="btn btn-pri btn-sm" disabled={busy || !clientId} onClick={makeDraft}>{busy ? "Working…" : "Turn into draft"}</button>}
        {open && askStatus && <button type="button" className="btn btn-pri btn-sm" disabled={busy} onClick={showStatus}>Show status text</button>}
        {u.draftId && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenDraft(u.draftId!)}>Open the draft</button>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{copied ? "Copied" : "Copy message"}</button>
        {open && <button type="button" className="btn btn-ghost btn-sm sm:ml-auto" disabled={busy} onClick={dismiss}>Dismiss</button>}
        {!open && u.handledBy && <span className="text-[12px] text-dim sm:ml-auto">{u.handledBy} · {fmtStamp(u.handledAt)}</span>}
      </div>
    </li>
  );
}

/** Tagged messages that arrived on WhatsApp and did not become a draft. */
export function UnmatchedTab({ clients, tag, onChanged, onOpenDraft }: {
  clients: ClientLite[]; tag: string; onChanged: () => void; onOpenDraft: (draftId: string) => void;
}) {
  const [state, setState] = useState<State>("open");
  const [rows, setRows] = useState<{ state: State; list: Unmatched[] } | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<Unmatched[]>(`/whatsapp/unmatched?state=${state}`).then((list) => { setRows({ state, list }); setError(""); }).catch((e) => setError(e.message));
  }, [state]);
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);
  const list = rows?.state === state ? rows.list : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" className="inline-flex rounded-lg border border-line bg-s1 p-0.5">
          {(["open", "closed"] as const).map((s) => (
            <button key={s} role="tab" aria-selected={state === s} onClick={() => setState(s)} className={`h-8 px-3 rounded-md text-[13px] font-medium ${state === s ? "bg-pri text-priink" : "text-mut hover:text-fg"}`}>
              {s === "open" ? "Needs a look" : "Handled"}
            </button>
          ))}
        </div>
        <p className="text-[12.5px] text-mut">Messages with {tag} (or #ADD, #STATUS) that did not become a draft, each with the reason.</p>
      </div>
      <Banner text={error} />
      {!list && !error && <div className="card h-40 animate-pulse !bg-s2" />}
      {list?.length === 0 && (state === "open"
        ? <Empty icon="check" title="Nothing unmatched" text="Every tagged message that arrived on WhatsApp has become a draft or has been dealt with." />
        : <div className="card px-6 py-10 text-center text-[13.5px] text-mut">Nothing has been handled yet.</div>)}
      {!!list?.length && (
        <ul className="flex flex-col gap-3">
          {list.map((u) => <Card key={u.id} u={u} clients={clients} onChanged={() => { load(); onChanged(); }} onOpenDraft={onOpenDraft} />)}
        </ul>
      )}
    </div>
  );
}
