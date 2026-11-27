"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon, Logo } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { ConnectionFacts, ManualForm, Panel, PinForm, STATUS, WebhookGuide } from "../../app/whatsapp/connect-parts";
import type { Connection } from "../../app/whatsapp/types";
import { Banner, Dialog, Kpi, KpiSkeleton, fmtStamp } from "../../app/orders/shared";

interface FarmRow {
  tenantId: string;
  name: string;
  status: "active" | "suspended";
  moduleOn: boolean;
  linkedNumbers: number;
  connection: Connection | null;
}
interface AdminState {
  platform: Connection | null;
  env: Record<string, boolean>;
  embeddedSignupReady: boolean;
  graph: { version: string; isDefault: boolean };
  webhookPath: string;
  farms: FarmRow[];
}

const ENV: { key: string; text: string; needed: "now" | "signup" }[] = [
  { key: "TOKEN_ENC_KEY", text: "Encrypts stored access tokens", needed: "now" },
  { key: "WHATSAPP_VERIFY_TOKEN", text: "Any long random text; pasted into Meta as the verify token", needed: "now" },
  { key: "WHATSAPP_APP_SECRET", text: "The Meta app secret; checks every webhook call", needed: "now" },
  { key: "META_APP_ID", text: "The Meta app ID", needed: "signup" },
  { key: "META_APP_SECRET", text: "The same app secret; exchanges Embedded Signup codes", needed: "signup" },
  { key: "META_ES_CONFIG_ID", text: "Embedded Signup configuration ID", needed: "signup" },
];

type FarmFilter = "all" | "connected" | "problem";

function FarmDialog({ farm, onClose, onState }: { farm: FarmRow; onClose: () => void; onState: (s: AdminState) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const c = farm.connection;
  const live = !!c && c.status !== "disconnected";
  const base = `/admin/whatsapp/farms/${farm.tenantId}`;
  const call = async (path: string, method: "POST" | "DELETE") => {
    setBusy(true);
    setError("");
    try {
      onState(await api<AdminState>(path, { method }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title={farm.name} sub="This farm’s own WhatsApp number" onClose={onClose}>
      <div className="flex flex-col gap-3.5">
        <Banner text={error} />
        {live && <ConnectionFacts c={c} />}
        {live && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => call(`${base}/check`, "POST")}>Check connection</button>
            <button type="button" className="btn btn-ghost btn-sm !text-urgfg" disabled={busy} onClick={() => { if (window.confirm(`Disconnect ${farm.name}’s number? LayerOne forgets the token.`)) void call(base, "DELETE"); }}>Disconnect</button>
          </div>
        )}
        {live && !c.coexistence && <PinForm onSubmit={async (pin) => onState(await api<AdminState>(`${base}/register`, { method: "POST", body: { pin } }))} />}
        <div className="border-t border-line pt-3.5">
          <h3 className="font-medium text-[13.5px] mb-2">{live ? "Replace the connection" : "Connect with ids and a token"}</h3>
          <ManualForm submitLabel="Check and connect" onSubmit={async (v) => onState(await api<AdminState>(base, { method: "POST", body: v }))} />
        </div>
      </div>
    </Dialog>
  );
}

export default function AdminWhatsappView() {
  const { session, logout } = useSession();
  const [data, setData] = useState<AdminState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<FarmFilter>("all");

  const load = useCallback(() => {
    api<AdminState>("/admin/whatsapp").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const call = async (path: string, method: "POST" | "DELETE" | "PATCH", body?: unknown) => {
    setBusy(true);
    setError("");
    try {
      setData(await api<AdminState>(path, { method, body }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const p = data?.platform ?? null;
  const live = !!p && p.status !== "disconnected";
  const farms = data?.farms ?? [];
  const isLive = (f: FarmRow) => !!f.connection && f.connection.status !== "disconnected";
  const shown = farms.filter((f) =>
    f.name.toLowerCase().includes(q.trim().toLowerCase()) &&
    (filter === "all" || (filter === "connected" ? f.connection?.status === "connected" : f.connection?.status === "error")),
  );
  const open = farms.find((f) => f.tenantId === editing);

  return (
    <div className="flex-1 bg-bg min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="px-4 sm:px-8 h-[52px] flex items-center gap-4">
          <Logo size={30} />
          <span className="pill pill-pri">Super admin</span>
          <Link href="/admin" className="btn btn-ghost btn-sm">Farms and leads</Link>
          <span className="ml-auto text-sm text-mut hidden sm:block">{session.user.email}</span>
          <ThemeToggle className="" />
          <button onClick={logout} className="btn btn-ghost btn-sm"><Icon name="logout" size={16} />Log out</button>
        </div>
      </header>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        <div>
          <h1 className="font-semibold text-2xl tracking-tight">WhatsApp</h1>
          <p className="text-mut">The shared LayerOne number, and every farm’s own connection.</p>
        </div>
        <Banner text={error} />
        {!data && !error && <><KpiSkeleton /><div className="card h-80 animate-pulse !bg-s2" /></>}

        {data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Kpi icon="chat" label="Shared number" value={<span className="text-[17px]">{live ? STATUS[p.status].label : "Not set up"}</span>} tone={p?.status === "connected" ? "ok" : "att"} />
              <Kpi icon="check" label="Farms with their own number" value={farms.filter((f) => f.connection?.status === "connected").length} tone="pri" />
              <Kpi icon="clock" label="Connections needing attention" value={farms.filter((f) => f.connection?.status === "error").length} tone={farms.some((f) => f.connection?.status === "error") ? "urg" : "ok"} />
              <Kpi icon="users" label="Linked team numbers" value={farms.reduce((n, f) => n + f.linkedNumbers, 0)} tone="pri" />
            </div>

            <div className="grid gap-4 xl:grid-cols-2 items-start">
              <Panel icon="chat" title="Shared LayerOne number" sub="Team members of any farm forward lists here. The farm is known only from their linked number." side={<span className={`pill ${p ? STATUS[p.status].pill : "pill-att"}`}>{p ? STATUS[p.status].label : "Not set up"}</span>}>
                {live && <ConnectionFacts c={p} />}
                {live && (
                  <>
                    <label className="flex items-start gap-3 rounded-lg border border-line p-3.5 cursor-pointer">
                      <input type="checkbox" role="switch" className="accent-pri w-4 h-4 mt-0.5" checked={p.helpReplies} disabled={busy} onChange={(e) => call("/admin/whatsapp/platform", "PATCH", { helpReplies: e.target.checked })} />
                      <span>
                        <span className="font-medium text-[13.5px]">Help replies from this number</span>
                        <span className="block text-[12.5px] text-mut mt-1">Confirms a linked number, asks for the farm code when a number is in two farms, and tells an unknown sender how to link (at most once a day each, 100 a day in all). Meta may charge this account. A farm’s own “Draft received” replies follow that farm’s setting.</span>
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => call("/admin/whatsapp/platform/check", "POST")}>Check connection</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReplacing((v) => !v)}>{replacing ? "Close" : "Enter a new token or number"}</button>
                      <button type="button" className="btn btn-ghost btn-sm !text-urgfg sm:ml-auto" disabled={busy} onClick={() => { if (window.confirm("Disconnect the shared number? No farm will receive forwarded lists until it is connected again.")) void call("/admin/whatsapp/platform", "DELETE"); }}>Disconnect</button>
                    </div>
                    <details className="text-[13px]">
                      <summary className="cursor-pointer text-mut">Register the number with its two-step PIN (needed once for a real number)</summary>
                      <div className="mt-2"><PinForm onSubmit={async (pin) => setData(await api<AdminState>("/admin/whatsapp/platform/register", { method: "POST", body: { pin } }))} /></div>
                    </details>
                  </>
                )}
                {(!live || replacing) && (
                  <ManualForm
                    submitLabel="Check with Meta and connect"
                    onSubmit={async (v) => { setData(await api<AdminState>("/admin/whatsapp/platform", { method: "POST", body: v })); setReplacing(false); }}
                  />
                )}
              </Panel>

              <div className="flex flex-col gap-4 min-w-0">
                <Panel icon="gear" title="Server settings" sub="Set on the API server (Render → Environment). Values are never shown here." side={<span className={`pill ${data.embeddedSignupReady ? "pill-ok" : ""}`}>{data.embeddedSignupReady ? "One-click sign-up ready" : "One-click sign-up off"}</span>}>
                  <ul className="divide-y divide-line">
                    {ENV.map((e) => (
                      <li key={e.key} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <div className="min-w-0 flex-1">
                          <code className="font-mono text-[12.5px]">{e.key}</code>
                          <div className="text-[12px] text-mut">{e.text}{e.needed === "signup" ? " · only for the Connect WhatsApp button" : ""}</div>
                        </div>
                        <span className={`pill ${data.env[e.key] ? "pill-ok" : e.needed === "now" ? "pill-att" : ""}`}>{data.env[e.key] ? "Set" : "Not set"}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[12px] text-dim">Graph API version {data.graph.version}.</p>
                  {!data.graph.isDefault && <Banner tone="att" text="WHATSAPP_GRAPH_URL points the server somewhere other than Meta. Use that only for testing: remove it in production." />}
                </Panel>
                <Panel icon="shield" title="Webhook set-up in Meta" sub="One webhook for the shared number and every farm.">
                  <WebhookGuide path={data.webhookPath} ready={data.env.WHATSAPP_VERIFY_TOKEN && data.env.WHATSAPP_APP_SECRET} />
                </Panel>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-[15px] mr-auto">Farms</h2>
              <select className="inp !w-48" aria-label="Filter farms" value={filter} onChange={(e) => setFilter(e.target.value as FarmFilter)}>
                <option value="all">All farms</option>
                <option value="connected">Connected</option>
                <option value="problem">Needs attention</option>
              </select>
              <input type="search" className="inp sm:!w-64" placeholder="Search farm" aria-label="Search farms" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="card overflow-x-auto">
              <table className="tbl min-w-[780px]">
                <thead><tr><th>Farm</th><th>Own number</th><th>Status</th><th>Last message</th><th>Linked team numbers</th><th /></tr></thead>
                <tbody>
                  {shown.length === 0 && <tr><td colSpan={6} className="text-mut">{farms.length ? "No farm matches." : "No farms yet."}</td></tr>}
                  {shown.map((f) => (
                    <tr key={f.tenantId}>
                      <td>
                        <div className="font-medium">{f.name}</div>
                        <div className="text-[12px] text-mut">{f.status === "suspended" ? "Suspended" : f.moduleOn ? "WhatsApp module on" : "WhatsApp module off"}</div>
                      </td>
                      <td className="tabular-nums">{isLive(f) ? f.connection!.displayPhone : "–"}</td>
                      <td>
                        {f.connection
                          ? <span className={`pill ${STATUS[f.connection.status].pill}`}>{STATUS[f.connection.status].label}{f.connection.needsRegistration ? " · not registered" : ""}</span>
                          : <span className="pill">Not connected</span>}
                        {f.connection?.lastError && <div className="text-[12px] text-urgfg mt-1 max-w-[320px]">{f.connection.lastError}</div>}
                      </td>
                      <td className="text-mut tabular-nums">{f.connection?.lastInboundAt ? fmtStamp(f.connection.lastInboundAt) : "–"}</td>
                      <td className="tabular-nums">{f.linkedNumbers}</td>
                      <td className="text-right"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(f.tenantId)}>Manage</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>

      {open && <FarmDialog key={open.tenantId} farm={open} onClose={() => setEditing(null)} onState={setData} />}
    </div>
  );
}
