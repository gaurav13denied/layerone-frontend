"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { api, ROLE_LABEL, type Role } from "@/lib/api";
import { Banner, fmtStamp } from "../orders/shared";
import { ConnectionFacts, CopyValue, ManualForm, Panel, PinForm, STATUS, WebhookGuide } from "./connect-parts";
import { EmbeddedSignup } from "./embedded-signup";
import type { ConnectionState, FarmSettings, LinkCode, MyLink, TeamNumber, TemplateState } from "./types";

const TEMPLATE_STATUS: Record<string, { label: string; pill: string }> = {
  "": { label: "Not checked", pill: "" },
  MISSING: { label: "Not created", pill: "" },
  PENDING: { label: "Waiting for Meta", pill: "pill-att" },
  APPROVED: { label: "Approved", pill: "pill-ok" },
  REJECTED: { label: "Rejected", pill: "pill-urg" },
  PAUSED: { label: "Paused by Meta", pill: "pill-urg" },
  DISABLED: { label: "Disabled by Meta", pill: "pill-urg" },
};

/* ---------- the farm's own number ---------- */

function NumberPanel({ state, owner, onState }: { state: ConnectionState; owner: boolean; onState: (s: ConnectionState) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const c = state.connection;
  const live = !!c && c.status !== "disconnected";

  const call = async (path: string, method: "POST" | "DELETE") => {
    setBusy(true);
    setError("");
    try {
      onState(await api<ConnectionState>(path, { method }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      icon="chat" title="Your WhatsApp number"
      sub="Tagged messages to this number arrive here by themselves, and you can send replies from it."
      side={<span className={`pill ${c ? STATUS[c.status].pill : "pill-att"}`}>{c ? STATUS[c.status].label : "Not connected"}</span>}
    >
      <Banner text={error} />
      {live && <ConnectionFacts c={c} />}
      {live && owner && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => call("/whatsapp/connection/check", "POST")}><Icon name="check" size={14} />Check connection</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setManual((v) => !v)}>{manual ? "Close" : "Enter a new token"}</button>
          <button
            type="button" className="btn btn-ghost btn-sm !text-urgfg sm:ml-auto" disabled={busy}
            onClick={() => { if (window.confirm("Disconnect this number? Its messages will no longer arrive and LayerOne forgets the token. Your WhatsApp account at Meta is not changed.")) void call("/whatsapp/connection", "DELETE"); }}
          >Disconnect</button>
        </div>
      )}
      {live && c.needsRegistration && owner && (
        <div className="rounded-lg border border-att/40 bg-att/[0.07] p-3.5 flex flex-col gap-2">
          <h3 className="font-medium text-[13.5px]">One more step: register the number</h3>
          <PinForm onSubmit={async (pin) => onState(await api<ConnectionState>("/whatsapp/connection/register", { method: "POST", body: { pin } }))} />
        </div>
      )}
      {live && !c.needsRegistration && !c.coexistence && owner && c.method === "manual" && (
        <details className="text-[13px]">
          <summary className="cursor-pointer text-mut">Sending says the number is not registered?</summary>
          <div className="mt-2"><PinForm onSubmit={async (pin) => onState(await api<ConnectionState>("/whatsapp/connection/register", { method: "POST", body: { pin } }))} /></div>
        </details>
      )}

      {!owner && !live && <p className="text-[13px] text-mut">Only the farm owner can connect a number.</p>}
      {owner && !state.server.tokenStorageReady && <Banner tone="att" text="The server cannot store access tokens yet (TOKEN_ENC_KEY is not set). Ask LayerOne support." />}

      {owner && !live && (
        <>
          {state.embeddedSignup.available ? (
            <EmbeddedSignup config={state.embeddedSignup} onConnected={onState} />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-pri" disabled><Icon name="chat" size={16} />Connect WhatsApp</button>
              <span className="text-[12.5px] text-mut max-w-lg">Not available yet: the one-click sign-up needs Meta’s approval of LayerOne as a WhatsApp provider. Until then use the ids and token below, the shared number, or paste messages.</span>
            </div>
          )}
          <button type="button" className="self-start text-[13px] text-pri hover:underline" aria-expanded={manual} onClick={() => setManual((v) => !v)}>{manual ? "Hide" : "Connect with ids and an access token (works with Meta’s test number)"}</button>
        </>
      )}
      {owner && manual && (
        <div className="rounded-lg border border-line p-3.5 flex flex-col gap-3">
          <ol className="text-[13px] text-mut list-decimal pl-5 flex flex-col gap-1">
            <li>In the Meta app dashboard open <b className="text-fg">WhatsApp → API Setup</b>.</li>
            <li>Copy the <b className="text-fg">Phone number ID</b> shown under the sending number.</li>
            <li>Copy the <b className="text-fg">WhatsApp Business Account ID</b> from the same page.</li>
            <li>Press <b className="text-fg">Generate access token</b> and copy it. That one expires within about a day; for lasting use make a system user token in Business settings.</li>
            <li>Paste all three here. LayerOne checks them with Meta before saving anything.</li>
          </ol>
          <p className="text-[12.5px] text-mut">The token must come from the same Meta app that sends webhooks to LayerOne, otherwise messages will not arrive.</p>
          <ManualForm
            submitLabel="Check and connect"
            onSubmit={async (v) => { onState(await api<ConnectionState>("/whatsapp/connection", { method: "POST", body: v })); setManual(false); }}
          />
        </div>
      )}
    </Panel>
  );
}

/* ---------- link my number to the shared LayerOne number ---------- */

function LinkPanel({ tag, owner }: { tag: string; owner: boolean }) {
  const [data, setData] = useState<MyLink | null>(null);
  const [team, setTeam] = useState<TeamNumber[] | null>(null);
  const [code, setCode] = useState<LinkCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<MyLink>("/whatsapp/link")
      .then((d) => {
        setData(d);
        // used, replaced or expired
        if (!d.codeExpiresAt) setCode(null);
      })
      .catch((e) => setError(e.message));
    if (owner) api<TeamNumber[]>("/whatsapp/team-numbers").then(setTeam).catch((e) => setError(e.message));
  }, [owner]);
  useEffect(() => { load(); }, [load]);
  // while a code is waiting, watch for it to arrive
  useEffect(() => {
    if (!code) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [code, load]);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const makeCode = () => act(async () => { const made = await api<LinkCode>("/whatsapp/link/code", { method: "POST" }); setCode(made); load(); });
  const unlink = () => act(async () => { await api("/whatsapp/link", { method: "DELETE" }); setCode(null); load(); });

  return (
    <Panel
      icon="users" title="Forward lists to the shared LayerOne number"
      sub="No number of your own needed. LayerOne knows which farm it is from your linked WhatsApp number."
      side={data && <span className={`pill ${data.link ? "pill-ok" : ""}`}>{data.link ? "Your number is linked" : "Not linked"}</span>}
    >
      <Banner text={error} />
      {!data && !error && <div className="h-20 rounded-lg bg-s2 animate-pulse" />}
      {data && !data.platform.available && <p className="text-[13px] text-mut">The shared LayerOne number is not set up yet.</p>}
      {data?.platform.available && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-mut">Shared number</span><span className="font-semibold tabular-nums">{data.platform.displayPhone}</span>
            {data.link && <span className="text-mut">· yours: <span className="text-fg tabular-nums">{data.link.phone ? `+${data.link.phone}` : "linked (number hidden by WhatsApp)"}</span> since {fmtStamp(data.link.verifiedAt)}</span>}
          </div>
          {code && (
            <div className="rounded-lg border border-pri/40 bg-pri/[0.06] p-3.5 flex flex-col gap-2" aria-live="polite">
              <p className="text-[13px]">From the WhatsApp you want to link, send this to <b className="tabular-nums">{code.displayPhone}</b>. It works once, for {code.minutes} minutes (until {fmtStamp(code.expiresAt)}). Do not share it.</p>
              <CopyValue value={code.message} label="link message" />
              <div className="flex flex-wrap items-center gap-2">
                {code.waLink && <a className="btn btn-pri btn-sm" href={code.waLink} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={14} />Open WhatsApp with it filled in</a>}
                <span className="text-[12px] text-mut">This panel updates when the message arrives.</span>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`btn btn-sm ${data.link || code ? "btn-ghost" : "btn-pri"}`} disabled={busy} onClick={makeCode}>{code ? "Make a new code" : data.link ? "Link a different number" : "Link my WhatsApp number"}</button>
            {data.link && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={unlink}>Unlink</button>}
          </div>
          <div className="text-[12.5px] text-mut flex flex-col gap-1">
            <p>Then send the list to the shared number with <span className="font-mono text-fg">{tag} Client name</span> on line one. To use a list your client sent: forward it to the shared number, then reply to that forwarded message with <span className="font-mono text-fg">{tag} Client name</span>.</p>
            <p>Your farm code is <span className="font-mono text-fg">{data.farmCode}</span>. {data.needsFarmCode
              ? <span className="text-attfg">Your number is linked to another farm too, so every message must include a line “farm: {data.farmCode}” or “@{data.farmCode}” on line one.</span>
              : "It is only needed if your number is also linked to another farm."}</p>
          </div>
        </>
      )}
      {owner && !!team?.length && (
        <div className="rounded-lg border border-line overflow-x-auto">
          <table className="tbl min-w-[460px]">
            <thead><tr><th>Team member</th><th>WhatsApp</th><th>Drafts</th><th /></tr></thead>
            <tbody>
              {team.map((m) => (
                <tr key={m.id}>
                  <td><div className="font-medium">{m.name}</div><div className="text-[12px] text-mut">{ROLE_LABEL[m.role as Role] ?? m.role}</div></td>
                  <td className="tabular-nums">{m.phone ? `+${m.phone}` : "hidden"}</td>
                  <td><span className={`pill ${m.canCreate ? "pill-ok" : ""}`}>{m.canCreate ? "Can create" : "Cannot create"}</span></td>
                  <td className="text-right"><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(async () => { await api(`/whatsapp/team-numbers/${m.id}`, { method: "DELETE" }); load(); })}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ---------- automatic behaviour ---------- */

function Toggle({ label, text, on, disabled, onChange }: { label: string; text: string; on: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-start gap-3 rounded-lg border border-line p-3.5 ${disabled ? "" : "cursor-pointer hover:bg-s2/60"}`}>
      <input type="checkbox" role="switch" className="accent-pri w-4 h-4 mt-0.5" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">
        <span className="flex items-center gap-2"><span className="font-medium text-[13.5px]">{label}</span><span className={`pill ${on ? "pill-ok" : ""}`}>{on ? "On" : "Off"}</span></span>
        <span className="block text-[12.5px] text-mut mt-1">{text}</span>
      </span>
    </label>
  );
}

function SettingsPanel({ owner }: { owner: boolean }) {
  const [s, setS] = useState<FarmSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api<FarmSettings>("/whatsapp/settings").then(setS).catch((e) => setError(e.message)); }, []);
  const save = async (body: Partial<FarmSettings>) => {
    setBusy(true);
    setError("");
    try {
      setS(await api<FarmSettings>("/whatsapp/settings", { method: "PATCH", body }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel icon="gear" title="Automatic behaviour" sub={owner ? "Both are off until you switch them on." : "Only the farm owner can change these."}>
      <Banner text={error} />
      {!s && !error && <div className="h-24 rounded-lg bg-s2 animate-pulse" />}
      {s && (
        <div className="grid gap-3 md:grid-cols-2">
          <Toggle
            label="Approve clear orders automatically" on={s.autoApprove} disabled={!owner || busy} onChange={(v) => save({ autoApprove: v })}
            text="Only a new order that arrived on WhatsApp from you, a linked team member or the client’s own contact, with the client known, every line an exact match and no possible duplicate. Everything else waits for you. It is marked “Approved automatically”."
          />
          <Toggle
            label="Short automatic replies" on={s.autoReply} disabled={!owner || busy} onChange={(v) => save({ autoReply: v })}
            text="“Draft received”, or what was wrong with the list, sent back to a linked team member or an opted-in client contact. Never to strangers. Meta may charge for messages beyond its free allowance."
          />
        </div>
      )}
    </Panel>
  );
}

/* ---------- templates ---------- */

function TemplatesPanel({ owner, connected }: { owner: boolean; connected: boolean }) {
  const [data, setData] = useState<TemplateState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api<TemplateState>("/whatsapp/templates").then(setData).catch((e) => setError(e.message)); }, [connected]);
  const run = async (path: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await api<TemplateState>(path, { method: "POST" });
      setData(res);
      if (res.failed?.length) setError(res.failed.map((f) => `${f.name}: ${f.message}`).join(" · "));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel
      icon="bill" title="Message templates"
      sub="Outside 24 hours of the client’s last message, WhatsApp allows only templates that Meta has approved."
      side={owner && connected && (
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run("/whatsapp/templates/refresh")}>Refresh status</button>
          <button type="button" className="btn btn-pri btn-sm" disabled={busy} onClick={() => run("/whatsapp/templates")}>{busy ? "Working…" : "Create missing templates"}</button>
        </div>
      )}
    >
      <Banner text={error} />
      {!connected && <p className="text-[13px] text-mut">Connect your own number first: templates live on your WhatsApp Business Account.</p>}
      {data && (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.templates.map((t) => {
            const st = TEMPLATE_STATUS[t.status] ?? { label: t.status, pill: "" };
            return (
              <li key={t.name} className="rounded-lg border border-line p-3.5 flex flex-col gap-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[13.5px] flex-1">{t.title}</span>
                  <span className={`pill ${st.pill}`}>{st.label}</span>
                </div>
                <p className="text-[12.5px] text-mut">{t.body}</p>
                <p className="font-mono text-[11.5px] text-dim break-all">{t.name} · {t.language}{t.category ? ` · ${t.category.toLowerCase()}` : ""}</p>
                {t.reason && <p className="text-[12px] text-urgfg">Meta’s reason: {t.reason}</p>}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[12px] text-dim">The order confirmation uses the first one today. The other three are ready for shipping and billing messages, which are still sent by hand.</p>
    </Panel>
  );
}

/* ---------- the tab ---------- */

export function ConnectionTab({ tag, owner, onChanged }: { tag: string; owner: boolean; onChanged: () => void }) {
  const [state, setState] = useState<ConnectionState | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<ConnectionState>("/whatsapp/connection").then(setState).catch((e) => setError(e.message)); }, []);
  const update = useCallback((s: ConnectionState) => { setState(s); onChanged(); }, [onChanged]);
  const connected = !!state?.connection && state.connection.status !== "disconnected";

  return (
    <div className="flex flex-col gap-4">
      <Banner text={error} />
      {!state && !error && <div className="card h-56 animate-pulse !bg-s2" />}
      {state && (
        <>
          <div className="grid gap-4 xl:grid-cols-2 items-start">
            <NumberPanel state={state} owner={owner} onState={update} />
            <LinkPanel tag={tag} owner={owner} />
          </div>
          <SettingsPanel owner={owner} />
          <TemplatesPanel key={state.connection?.wabaId ?? "none"} owner={owner} connected={connected} />
          {owner && (
            <Panel icon="shield" title="Webhook set-up in Meta" sub="Done once for the Meta app, by whoever manages it. If you connect with the Connect WhatsApp button, LayerOne has already done this.">
              <WebhookGuide path={state.webhookPath} ready={state.server.webhookReady} />
            </Panel>
          )}
          <p className="text-[12px] text-dim">WhatsApp groups cannot be read by any app. A list from a group is forwarded, or pasted here, with {tag} and the client’s name on line one. Nothing is sent without your tap, except the automatic replies if you switch them on.</p>
        </>
      )}
    </div>
  );
}
