"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { BambuLink } from "./bambu-link";
import { DeletePrinterDialog, EditAccountDialog, EditPrinterDialog, RemovedPrinters, type RemovedPrinter } from "./manage";

interface Connection { key: string; brand: string; label: string; via: "connector" | "manual" | "login"; identifier: string; help: string }
interface Account {
  id: string; label: string; connection: string; brand: string; identifier: string; location: string;
  status: "waiting" | "connected" | "error" | "manual"; lastError: string; lastSyncAt: string | null; printers: number; linked: boolean;
}
interface Printer {
  id: string; accountId: string | null; name: string; brand: string; model: string; hasAMS: boolean;
  location: string; active: boolean; manual: boolean; state: string; percent: number; minutesLeft: number; jobName: string; updatedAt: string | null;
}
interface Connector { id: string; name: string; keyPrefix: string; lastSeenAt: string | null }
interface Data { refreshMinutes?: number; connections: Connection[]; accounts: Account[]; printers: Printer[]; removed?: RemovedPrinter[]; connectors: Connector[] }
type Managing = null | { kind: "edit" | "delete"; printer: Printer } | { kind: "account"; account: Account };

const STATE: Record<string, { label: string; pill: string; bar?: string }> = {
  printing: { label: "Printing", pill: "pill-pri" },
  paused: { label: "Paused", pill: "pill-att", bar: "var(--att)" },
  harvest: { label: "Ready to harvest", pill: "pill-att", bar: "var(--att)" },
  failed: { label: "Failed", pill: "pill-urg", bar: "var(--urg)" },
  offline: { label: "Offline", pill: "" },
  idle: { label: "Idle", pill: "pill-ok" },
};
const ACCOUNT_STATUS: Record<Account["status"], { label: string; pill: string }> = {
  connected: { label: "Connected", pill: "pill-ok" },
  waiting: { label: "Waiting for connector", pill: "pill-att" },
  error: { label: "Error", pill: "pill-urg" },
  manual: { label: "Manual", pill: "" },
};

/** The address the connector posts to: the same API this page talks to. */
/** The Windows connector is too large for the website build, so it is served from a GitHub Release. */
const CONNECTOR_URL =
  process.env.NEXT_PUBLIC_CONNECTOR_URL ??
  "https://github.com/gaurav13denied/layerone-frontend/releases/download/connector-v1/layerone-connector.exe";
const SERVER_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
/** A Bambu email account is read by LayerOne itself once signed in; it never waits for the connector. */
const accountStatus = (a: Account) =>
  a.connection === "bambu_cloud" && !a.linked && a.status !== "error" ? { label: "Not signed in", pill: "pill-att" } : ACCOUNT_STATUS[a.status];

/** A live printer whose status is older than this is shown as stale. */
const STALE_MINUTES = 15;
/** Whole minutes since an ISO time; null when there is none. Called at render from the 20-second reload. */
function minutesSince(iso: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 60_000));
}
const ago = (min: number) => (min < 1 ? "just now" : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.floor(min / 60)} h ago` : `${Math.floor(min / 1440)} d ago`);
function Freshness({ at, live }: { at: string | null; live: boolean }) {
  const min = minutesSince(at);
  if (min === null) return null;
  const stale = live && min > STALE_MINUTES;
  return <div className={`text-xs tabular-nums ${stale ? "text-attfg font-semibold" : "text-mut"}`}>{stale ? `Stale · ${ago(min)}` : `Updated ${ago(min)}`}</div>;
}
function Refreshed({ at, every }: { at: string | null; every?: number }) {
  const min = minutesSince(at);
  return <div className="text-xs text-mut tabular-nums">{min === null ? "Not refreshed yet" : `Refreshed ${ago(min)}`}{every ? ` · auto every ${every} min` : ""}</div>;
}

const left = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m left` : `${min}m left`);

export default function PrintingView() {
  const { session } = useSession();
  const role = session.user.role;
  const canEdit = role === "tenant_admin" || role === "manager";
  const canOperate = canEdit || role === "operator";
  const enabled = session.tenant!.modules.includes("printing");

  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [modal, setModal] = useState<null | "account" | "connector">(null);
  const [conn, setConn] = useState("bambu_cloud");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [relink, setRelink] = useState("");
  const [managing, setManaging] = useState<Managing>(null);

  const load = useCallback(() => {
    api<Data>("/printers").then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!enabled) return;
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [enabled, load]);

  const run = async (p: Promise<unknown>) => {
    setError("");
    await p.catch((e) => setError(e.message));
    load();
  };

  async function submit(e: FormEvent<HTMLFormElement>, path: string, pick: (f: FormData) => unknown, after?: (r: { key?: string }) => void) {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const res = await api<{ key?: string }>(path, { method: "POST", body: pick(new FormData(e.currentTarget)) });
      if (after) after(res);
      else setModal(null);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const managed = () => { setManaging(null); load(); };
  const accountOf = (id: string | null) => data?.accounts.find((a) => a.id === id);
  const open = (m: typeof modal) => { setFormError(""); setNewKey(""); setModal(m); };
  const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || undefined;

  if (!enabled) {
    return (<><PageHeader title="Printing" /><p className="p-8 text-mut">Printing is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }

  const brands = data ? [...new Set(data.printers.map((p) => p.brand || "Other"))] : [];
  const shown = data?.printers.filter((p) => filter === "all" || (p.brand || "Other") === filter) ?? [];
  // Out-of-service printers are not work waiting to happen.
  const counts = (s: string) => data?.printers.filter((p) => p.active && p.state === s).length ?? 0;
  const selected = data?.connections.find((c) => c.key === conn);
  const needsConnector = data?.accounts.some((a) => a.status !== "manual" && !a.linked && a.connection !== "bambu_cloud") && !data?.connectors.length;

  return (
    <>
      <PageHeader title="Printing" sub={data ? `${data.printers.length} printers · ${data.accounts.length} accounts · ${brands.length} brands` : undefined}>
        {canEdit && (
          <>
            {role === "tenant_admin" && <button className="btn btn-ghost btn-sm" onClick={() => open("connector")}><Icon name="arrow" size={14} style={{ transform: "rotate(90deg)" }} /><span className="hidden sm:inline">Download connector</span></button>}
            <button className="btn btn-pri btn-sm" onClick={() => { setConn("bambu_cloud"); setRelink(""); open("account"); }}><Icon name="plus" size={15} />Add printer</button>
          </>
        )}
      </PageHeader>

      <main className="p-4 sm:p-6 w-full flex flex-col gap-6">
        {error && <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>}
        {!data && !error && <div className="h-64 rounded-[10px] bg-s1 animate-pulse" />}

        {data && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[["Printing", counts("printing"), "printer", ""], ["Ready to harvest", counts("harvest"), "check", "att"], ["Failed", counts("failed"), "x", "urg"], ["Idle", counts("idle"), "clock", ""]].map(([l, n, ic, tone]) => (
                <div key={l as string} className="card p-3.5 flex items-center gap-4">
                  <span className={`chip ${tone === "urg" && n ? "!bg-urg/12 !text-urgfg" : tone === "att" && n ? "!bg-att/15 !text-attfg" : ""}`}><Icon name={ic as string} size={19} /></span>
                  <div><div className="font-semibold text-xl leading-none tabular-nums">{n}</div><div className="text-xs text-mut mt-1.5">{l}</div></div>
                </div>
              ))}
            </div>

            {/* accounts */}
            <section>
              <div className="flex items-center gap-3 mb-3">
                <h2 className="font-semibold text-[14px] flex-1">Printer accounts</h2>
                {role === "tenant_admin" && <button className="btn btn-ghost btn-sm" onClick={() => open("connector")}><Icon name="shield" size={15} />Connector app{data.connectors.length ? ` · ${data.connectors.length}` : ""}</button>}
              </div>
              {needsConnector && (
                <div className="rounded-xl border border-att/40 bg-att/10 px-4 py-3 text-sm text-attfg mb-3">
                  Live accounts need the LayerOne connector running on one always-on PC at the farm. Create its key under Connector.
                </div>
              )}
              {!data.accounts.length ? (
                <div className="card p-8 text-center">
                  <span className="chip mx-auto !w-12 !h-12"><Icon name="printer" size={24} /></span>
                  <h3 className="font-semibold text-lg mt-4">Add your first printer</h3>
                  <p className="text-mut mt-1 max-w-md mx-auto">Bambu Lab, Klipper, Prusa, OctoPrint or any other brand. Add every account you have; all their printers show up in one list.</p>
                  {canEdit && <button className="btn btn-pri mt-5" onClick={() => open("account")}>Add printer</button>}
                </div>
              ) : (
                <div className="grid sm:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
                  {data.accounts.map((a) => (
                    <div key={a.id} className="card p-3.5 flex flex-col gap-3">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="lbl">{a.brand}</div>
                          <div className="font-semibold mt-1 truncate">{a.label}</div>
                        </div>
                        <span className={`pill ${accountStatus(a).pill}`}>{accountStatus(a).label}</span>
                      </div>
                      <div className="text-[13px] text-mut font-mono truncate" title={a.identifier}>{a.identifier || "–"}</div>
                      {a.lastError && <div className="text-[13px] text-urgfg">{a.lastError}</div>}
                      {a.linked && <Refreshed at={a.lastSyncAt} every={data.refreshMinutes} />}
                      <div className="flex items-center gap-2 mt-auto pt-1 text-sm">
                        <span className="font-semibold tabular-nums">{a.printers}</span><span className="text-mut">printer{a.printers === 1 ? "" : "s"}{a.location ? ` · ${a.location}` : ""}</span>
                        {canEdit && a.linked && a.status === "connected" && (
                          <button className="ml-auto text-xs font-semibold text-pri hover:underline" onClick={() => run(api(`/printer-accounts/${a.id}/sync`, { method: "POST" }))}>Sync now</button>
                        )}
                        {canEdit && a.connection === "bambu_cloud" && (!a.linked || a.status === "error") && (
                          <button className="ml-auto text-xs font-semibold text-pri hover:underline" onClick={() => { setConn("bambu_cloud"); setRelink(a.identifier); open("account"); }}>Sign in</button>
                        )}
                      </div>
                      {canEdit && (
                        <div className="flex justify-end gap-3 border-t border-line pt-2.5">
                          <button className="text-xs font-semibold text-mut hover:text-pri" onClick={() => setManaging({ kind: "account", account: a })}>Edit</button>
                          <button className="text-xs font-semibold text-mut hover:text-urgfg"
                            onClick={() => { if (confirm(`Remove the account "${a.label}" and its ${a.printers} printer(s)?\n\nThey are taken off Printing, new weekly plans, the printer calendar and Home. Past print jobs keep the printer names.\n\nThis cannot be undone: none of this account's printers can be restored, including ones deleted earlier. Adding the account again lists them as new printers.`)) run(api(`/printer-accounts/${a.id}`, { method: "DELETE" })); }}>
                            Remove account
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* printers */}
            {data.printers.length > 0 && (
              <section>
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <h2 className="font-semibold text-[14px] flex-1">All printers</h2>
                  <div className="flex gap-1 p-1 rounded-xl bg-s1 border border-line overflow-x-auto">
                    {["all", ...brands].map((b) => (
                      <button key={b} onClick={() => setFilter(b)} aria-pressed={filter === b}
                        className={`h-8 px-3 rounded-lg text-[13px] font-semibold whitespace-nowrap ${filter === b ? "bg-pri text-priink" : "text-mut hover:text-fg"}`}>
                        {b === "all" ? `All · ${data.printers.length}` : b}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
                  {shown.map((p) => {
                    const s = STATE[p.state] ?? STATE.idle;
                    return (
                      <div key={p.id} className="card p-3.5 flex flex-col gap-3 min-w-0">
                        <div className={`flex items-start gap-3 ${p.active ? "" : "opacity-70"}`}>
                          <div className="min-w-0 flex-1">
                            <div className="font-mono font-medium">{p.name}</div>
                            <div className="text-[13px] text-mut truncate">{[p.brand, p.model, p.hasAMS && "AMS", p.location].filter(Boolean).join(" · ")}</div>
                          </div>
                          {p.active
                            ? <span className={`pill ${s.pill}`}>{p.state === "printing" && <span className="dot dot-info pulse-dot" />}{s.label}</span>
                            : <span className="pill pill-att">Out of service</span>}
                        </div>
                        <div className="text-sm min-h-5 truncate" title={p.jobName || undefined}>{p.jobName || <span className="text-dim">Nothing running</span>}</div>
                        <div className="flex items-center gap-3">
                          <div className="bar flex-1"><i style={{ width: `${p.percent}%`, background: s.bar }} /></div>
                          <span className="text-xs text-mut tabular-nums">
                            {p.manual ? "Manual" : p.state === "printing" ? `${p.percent}% · ${left(p.minutesLeft)}` : `${p.percent}%`}
                          </span>
                        </div>
                        <Freshness at={p.updatedAt} live={!p.manual} />
                        {p.manual && canOperate && p.active && (
                          <div className="flex gap-2 pt-1">
                            {p.state !== "printing" && <button className="btn btn-sm flex-1" onClick={() => run(api(`/printers/${p.id}/state`, { method: "POST", body: { state: "printing" } }))}>Started</button>}
                            {p.state === "printing" && <button className="btn btn-sm btn-pri flex-1" onClick={() => run(api(`/printers/${p.id}/state`, { method: "POST", body: { state: "harvest" } }))}>Finished</button>}
                            {p.state === "printing" && <button className="btn btn-sm flex-1" onClick={() => run(api(`/printers/${p.id}/state`, { method: "POST", body: { state: "failed" } }))}>Failed</button>}
                            {(p.state === "harvest" || p.state === "failed") && <button className="btn btn-sm flex-1" onClick={() => run(api(`/printers/${p.id}/state`, { method: "POST", body: { state: "idle" } }))}>Clear plate</button>}
                          </div>
                        )}
                        {canEdit && (
                          <div className="flex justify-end gap-3 border-t border-line pt-2.5 mt-auto">
                            <button className="text-xs font-semibold text-mut hover:text-pri" aria-label={`Edit ${p.name}`} onClick={() => setManaging({ kind: "edit", printer: p })}>Edit</button>
                            <button className="text-xs font-semibold text-mut hover:text-urgfg" aria-label={`Delete ${p.name}`} onClick={() => setManaging({ kind: "delete", printer: p })}>Delete</button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {canEdit && (
              <RemovedPrinters printers={data.removed ?? []} accountName={(id) => accountOf(id)?.label ?? ""}
                onRestore={(id) => run(api(`/printers/${id}/restore`, { method: "POST" }))} />
            )}
          </>
        )}
      </main>

      {managing?.kind === "edit" && (
        <EditPrinterDialog printer={managing.printer} modelFromBambu={!!accountOf(managing.printer.accountId)?.linked} onClose={() => setManaging(null)} onSaved={managed} />
      )}
      {managing?.kind === "delete" && (
        <DeletePrinterDialog printer={managing.printer} synced={!managing.printer.manual} onClose={() => setManaging(null)} onDeleted={managed} />
      )}
      {managing?.kind === "account" && data && (
        <EditAccountDialog account={managing.account} identifierLabel={data.connections.find((c) => c.key === managing.account.connection)?.identifier ?? ""}
          onClose={() => setManaging(null)} onSaved={managed} />
      )}

      {modal === "account" && data && (
        <Modal title="Add printers" onClose={() => setModal(null)}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="lbl">Which printer do you have?</span>
              <div className="grid grid-cols-2 gap-2">
                {data.connections.map((c) => (
                  <button type="button" key={c.key} onClick={() => setConn(c.key)} aria-pressed={conn === c.key}
                    className={`text-left rounded-xl border p-3 transition-colors ${conn === c.key ? "border-pri bg-pri/10" : "border-line hover:border-pri/40"}`}>
                    <div className="lbl">{c.brand}</div>
                    <div className="text-[13.5px] font-semibold mt-0.5">{c.label}</div>
                  </button>
                ))}
              </div>
              {selected && <p className="text-[13px] text-mut mt-1">{selected.help}</p>}
            </div>
            {conn === "bambu_cloud" ? (
              <BambuLink defaultEmail={relink} onDone={() => { setModal(null); load(); }} />
            ) : (
          <form className="flex flex-col gap-4"
            onSubmit={(e) => conn === "manual"
              ? submit(e, "/printers", (f) => ({ name: str(f, "name"), brand: str(f, "brand"), model: str(f, "model"), location: str(f, "location"), hasAMS: f.get("hasAMS") === "on" }))
              : submit(e, "/printer-accounts", (f) => ({ label: str(f, "label"), connection: conn, identifier: str(f, "identifier"), location: str(f, "location") }))}>
            {conn === "manual" ? (
              <>
                <label className="flex flex-col gap-1.5"><span className="lbl">Printer name</span>
                  <input name="name" required className="inp" placeholder="e.g. Ender-1" /></label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5"><span className="lbl">Brand</span><input name="brand" className="inp" placeholder="Creality" /></label>
                  <label className="flex flex-col gap-1.5"><span className="lbl">Model</span><input name="model" className="inp" placeholder="Ender 3 V3" /></label>
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="hasAMS" className="accent-pri w-4 h-4" />Has a multi-colour unit (AMS / MMU)</label>
              </>
            ) : (
              <>
                <label className="flex flex-col gap-1.5"><span className="lbl">Name for this account</span>
                  <input name="label" required minLength={2} className="inp" placeholder="e.g. Bambu account · Pune" /></label>
                <label className="flex flex-col gap-1.5"><span className="lbl">{selected?.identifier}</span>
                  <input name="identifier" className="inp" autoComplete="off" /></label>
              </>
            )}
            <label className="flex flex-col gap-1.5"><span className="lbl">Location (optional)</span>
              <input name="location" className="inp" placeholder="Pune" /></label>
            {selected?.via === "connector" && (
              <p className="text-[13px] text-mut">Passwords and access codes are never typed here. They stay on your connector PC, which sends only the printer list and status.</p>
            )}
            {formError && <p role="alert" className="text-sm text-urgfg">{formError}</p>}
            <button className="btn btn-pri" disabled={busy}>{busy ? "Adding…" : conn === "manual" ? "Add printer" : "Add account"}</button>
          </form>
            )}
          </div>
        </Modal>
      )}

      {modal === "connector" && data && (
        <Modal title="Connector app for Klipper, Prusa and OctoPrint" onClose={() => setModal(null)}>
          <div className="flex flex-col gap-5">
            <p className="text-sm text-mut">A small program on one always-on PC at your farm, on the same WiFi as the printers. It reads Klipper, Prusa and OctoPrint printers and shows their status here. It never starts, stops or changes a print.</p>
            {data.connectors.length > 0 && (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {data.connectors.map((c) => {
                  const running = minutesSince(c.lastSeenAt) === 0;
                  return (
                    <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 font-semibold text-sm">
                          <span className="truncate">{c.name}</span>
                          {running && <span className="pill pill-ok"><span className="dot dot-ok" />Running</span>}
                        </div>
                        <div className="text-[13px] text-mut font-mono">{c.keyPrefix}… · {c.lastSeenAt ? `last seen ${new Date(c.lastSeenAt).toLocaleString("en-IN")}` : "never connected"}</div>
                      </div>
                      <button className="text-xs font-semibold text-mut hover:text-urgfg"
                        onClick={() => { if (confirm(`Revoke the key for "${c.name}"? That connector will stop sending data.`)) run(api(`/connectors/${c.id}`, { method: "DELETE" })); }}>Revoke</button>
                    </li>
                  );
                })}
              </ul>
            )}
            <ol className="flex flex-col gap-4">
              <li className="flex gap-3">
                <span className="shrink-0 w-6 h-6 rounded-full bg-pri text-priink text-[12px] font-semibold flex items-center justify-center">1</span>
                <div className="min-w-0 flex-1 flex flex-col gap-2">
                  <div className="text-sm font-semibold">Download the program</div>
                  <a className="btn btn-pri justify-center" href={CONNECTOR_URL} download><Icon name="arrow" size={15} style={{ transform: "rotate(90deg)" }} />Download connector for Windows</a>
                  <div className="text-[12.5px] text-mut">Open the file. If Windows shows a blue “Windows protected your PC” box, click <b>More info</b> → <b>Run anyway</b> (the file is new and unsigned).</div>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-6 h-6 rounded-full bg-pri text-priink text-[12px] font-semibold flex items-center justify-center">2</span>
                <div className="min-w-0 flex-1 flex flex-col gap-2">
                  <div className="text-sm font-semibold">Create a key and paste it into the program</div>
                  {newKey ? (
                    <div className="rounded-xl border border-ok/40 bg-ok/10 p-3">
                      <div className="text-[13px] font-semibold text-okfg">Your key. Copy it now: it is shown only once.</div>
                      <code className="block mt-1.5 font-mono text-[13px] break-all select-all">{newKey}</code>
                    </div>
                  ) : (
                    <form className="flex gap-2" onSubmit={(e) => submit(e, "/connectors", (f) => ({ name: str(f, "name") }), (r) => setNewKey(r.key ?? ""))}>
                      <input name="name" required minLength={2} className="inp" placeholder="Name of the PC, e.g. Office PC" />
                      <button className="btn btn-pri" disabled={busy}>Create key</button>
                    </form>
                  )}
                </div>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 w-6 h-6 rounded-full bg-pri text-priink text-[12px] font-semibold flex items-center justify-center">3</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">You can close the window</div>
                  <div className="text-[12.5px] text-mut">The connector keeps running in the background and starts by itself with Windows. Your printers appear here within a minute, and this PC shows as Running above.</div>
                  <div className="text-[12.5px] text-mut mt-1">To stop it, open the program again and press <b>S</b>.</div>
                </div>
              </li>
            </ol>
            {formError && <p role="alert" className="text-sm text-urgfg">{formError}</p>}
            <details className="text-[13px] text-mut">
              <summary className="cursor-pointer font-medium select-none">Other ways to run it</summary>
              <p className="mt-2">Already have a key? <a className="underline" href={CONNECTOR_URL} download>Download the Windows program</a> again. On a Raspberry Pi, Linux or Mac, or to run it with Node.js (<span className="font-mono">npm start</span>), follow <span className="font-mono">README.md</span> in the <span className="font-mono">connector</span> folder. The server address to type there is <code className="font-mono break-all select-all">{SERVER_URL}</code></p>
            </details>
          </div>
        </Modal>
      )}
    </>
  );
}
