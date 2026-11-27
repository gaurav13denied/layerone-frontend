"use client";

/* Pieces shared by the farm's Connection tab and the super admin's WhatsApp page. */

import { useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Banner, Field, fmtStamp } from "../orders/shared";
import type { Connection } from "./types";

export const STATUS: Record<Connection["status"], { label: string; pill: string }> = {
  connected: { label: "Connected", pill: "pill-ok" },
  error: { label: "Needs attention", pill: "pill-urg" },
  disconnected: { label: "Disconnected", pill: "" },
};

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
/** The address Meta must call. Relative API addresses are made absolute with this site's own. */
export function webhookUrl(path: string) {
  const base = API_BASE.startsWith("http") ? API_BASE : `${typeof window === "undefined" ? "" : window.location.origin}${API_BASE}`;
  return `${base.replace(/\/+$/, "")}${path}`;
}

export function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <span className="flex items-center gap-2 min-w-0">
      <code className="font-mono text-[12.5px] rounded-md border border-line bg-s2/60 px-2 py-1 truncate flex-1">{value}</code>
      <button type="button" className="btn btn-ghost btn-sm" aria-label={`Copy ${label}`} onClick={copy}>{copied ? "Copied" : "Copy"}</button>
    </span>
  );
}

export function Panel({ icon, title, sub, side, children }: { icon: string; title: string; sub?: ReactNode; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-5 flex flex-col gap-3.5 min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid place-items-center w-9 h-9 rounded-lg bg-pri/10 text-pri flex-none"><Icon name={icon} size={18} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-[14.5px]">{title}</h2>
          {sub && <p className="text-[12.5px] text-mut">{sub}</p>}
        </div>
        {side}
      </div>
      {children}
    </section>
  );
}

export function ConnectionFacts({ c }: { c: Connection }) {
  const rows: [string, ReactNode][] = [
    ["Number", <span key="n" className="font-medium tabular-nums">{c.displayPhone || "–"}{c.verifiedName ? ` · ${c.verifiedName}` : ""}</span>],
    ["Phone Number ID", <span key="p" className="font-mono text-[12.5px]">{c.phoneNumberId}</span>],
    ["Business Account ID", <span key="w" className="font-mono text-[12.5px]">{c.wabaId}</span>],
    ["Connected", `${fmtStamp(c.connectedAt)}${c.method === "embedded" ? " with Connect WhatsApp" : " by ids and token"}${c.coexistence ? " · also on the Business app" : ""}`],
    ["Last message received", c.lastInboundAt ? fmtStamp(c.lastInboundAt) : "Nothing yet"],
  ];
  return (
    <>
      {c.status !== "disconnected" && c.lastError && <Banner text={c.lastError} />}
      {c.warning && <Banner tone="att" text={c.warning} />}
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[13px]">
        {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="text-mut">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>))}
      </dl>
    </>
  );
}

/** Phone Number ID, account id and token. The token is never shown again after saving. */
export function ManualForm({ submitLabel, onSubmit }: { submitLabel: string; onSubmit: (v: { phoneNumberId: string; wabaId: string; accessToken: string }) => Promise<void> }) {
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit({ phoneNumberId: phoneNumberId.trim(), wabaId: wabaId.trim(), accessToken: accessToken.trim() });
      setAccessToken("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Banner text={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Phone Number ID"><input className="inp tabular-nums" required inputMode="numeric" pattern="\d{5,32}" title="Digits only" value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} /></Field>
        <Field label="WhatsApp Business Account ID"><input className="inp tabular-nums" required inputMode="numeric" pattern="\d{5,32}" title="Digits only" value={wabaId} onChange={(e) => setWabaId(e.target.value)} /></Field>
      </div>
      <Field label="Access token" hint="Stored encrypted. It is never shown again.">
        <input className="inp font-mono" type="password" required autoComplete="off" spellCheck={false} value={accessToken} onChange={(e) => setAccessToken(e.target.value)} />
      </Field>
      <div><button type="submit" className="btn btn-pri btn-sm" disabled={busy}>{busy ? "Checking with Meta…" : submitLabel}</button></div>
    </form>
  );
}

export function PinForm({ onSubmit }: { onSubmit: (pin: string) => Promise<void> }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setDone(false);
    try {
      await onSubmit(pin);
      setPin("");
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <Banner text={error} />
      <p className="text-[12.5px] text-mut">If two-step verification is already on for this number, enter that 6-digit PIN. If it is not, the PIN you enter becomes it: write it down. Meta allows only 10 tries in 72 hours. LayerOne does not keep the PIN.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input className="inp tabular-nums !w-36" type="password" inputMode="numeric" autoComplete="off" required pattern="\d{6}" maxLength={6} aria-label="6-digit PIN" placeholder="6-digit PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        <button type="submit" className="btn btn-pri btn-sm" disabled={busy || pin.length !== 6}>{busy ? "Registering…" : "Register number"}</button>
        {done && <span className="pill pill-ok">Registered</span>}
      </div>
    </form>
  );
}

/** What to paste into the Meta app, once. */
export function WebhookGuide({ path, ready }: { path: string; ready: boolean }) {
  const url = webhookUrl(path);
  return (
    <ol className="flex flex-col gap-3 text-[13px] list-decimal pl-5">
      <li>In the Meta app dashboard open <b>WhatsApp → Configuration</b> (for some apps: <b>Use cases → Customize → Configuration</b>).</li>
      <li>
        Paste this as the <b>Callback URL</b>:
        <div className="mt-1.5"><CopyValue value={url} label="webhook address" /></div>
        {!url.startsWith("https://") && <p className="text-[12px] text-attfg mt-1">Meta only accepts a public https address. This one works on your computer only.</p>}
      </li>
      <li>As the <b>Verify token</b> paste the same value the server has in <code className="font-mono">WHATSAPP_VERIFY_TOKEN</code>, then press <b>Verify and save</b>. The server also needs <code className="font-mono">WHATSAPP_APP_SECRET</code>: the app secret from <b>App settings → Basic</b>. {ready ? <span className="pill pill-ok">Both are set on the server</span> : <span className="pill pill-att">Not set on the server yet</span>}</li>
      <li>Under <b>Webhook fields</b> subscribe to <code className="font-mono">messages</code> and <code className="font-mono">message_template_status_update</code>. For numbers that stay on the WhatsApp Business app also subscribe to <code className="font-mono">smb_message_echoes</code>.</li>
      <li>Switch the app to <b>Live</b> mode when you use real numbers: Meta says some webhooks are not sent while an app is in development.</li>
    </ol>
  );
}
