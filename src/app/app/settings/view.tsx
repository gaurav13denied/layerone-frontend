"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CalendarTab } from "./calendar-tab";

interface Business {
  legalName: string; address: string; gstin: string; state: string; billPrefix: string; defaultGstRate: number;
  hsnDefault: string; bankDetails: string; upi: string; paymentTermsDays: number; dueDateDefaultDays: number;
  whatsappTag: string; dueSoonDays: number; harvestWaitMinutes: number; filamentCountDays: number; filamentSafetyPct: number;
}
interface Location {
  id: string; name: string; city: string; deliveryDays: number; courier: "shiprocket" | "local"; autoDelivered: boolean;
  opensAt: string; closesAt: string; packingBufferDays: number; isDefault: boolean; active: boolean;
}
interface Settings { business: Business; locations: Location[]; multiLocation: boolean }
interface Connection {
  key: string; name: string; usedFor: string; status: "connected" | "attention" | "not_connected" | "not_available";
  note: string; count: number; lastSeenAt: string | null; href: string | null;
}

type Tab = "business" | "locations" | "defaults" | "calendar" | "connections";
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: "business", label: "Business", icon: "building" },
  { key: "locations", label: "Locations", icon: "truck" },
  { key: "defaults", label: "Defaults & alerts", icon: "bell" },
  { key: "calendar", label: "Calendar", icon: "cal" },
  { key: "connections", label: "Connections", icon: "layers" },
];

const CONN_STATUS: Record<Connection["status"], { label: string; pill: string }> = {
  connected: { label: "Connected", pill: "pill-ok" },
  attention: { label: "Needs attention", pill: "pill-att" },
  not_connected: { label: "Not connected", pill: "" },
  not_available: { label: "Not available yet", pill: "" },
};
const CONN_ICON: Record<string, string> = {
  bambu: "printer", connector: "shield", whatsapp: "chat", shiprocket: "truck", amazon: "bag", flipkart: "bag",
  website: "bag", google_calendar: "cal", razorpay: "bill", claude: "inbox", tally: "chart",
};

/** The bill details a GST bill cannot be printed without. */
const BILL_REQUIRED: (keyof Business)[] = ["legalName", "address", "gstin", "state", "bankDetails"];
const NUMERIC: (keyof Business)[] = ["defaultGstRate", "paymentTermsDays", "dueDateDefaultDays", "dueSoonDays", "harvestWaitMinutes", "filamentCountDays", "filamentSafetyPct"];
const FIELD_LABEL: Partial<Record<keyof Business, string>> = {
  defaultGstRate: "GST rate", paymentTermsDays: "Payment terms", dueDateDefaultDays: "Due date default", dueSoonDays: "Due soon",
  harvestWaitMinutes: "Harvest wait", filamentCountDays: "Filament count reminder", filamentSafetyPct: "Filament safety",
};

const BUSINESS_KEYS: (keyof Business)[] = ["legalName", "address", "gstin", "state", "billPrefix", "defaultGstRate", "hsnDefault", "bankDetails", "upi", "paymentTermsDays"];
const DEFAULT_KEYS: (keyof Business)[] = ["dueDateDefaultDays", "dueSoonDays", "harvestWaitMinutes", "filamentCountDays", "filamentSafetyPct", "whatsappTag"];

type Values = Partial<Record<keyof Business, string>>;
const pick = (b: Business, keys: (keyof Business)[]): Values => Object.fromEntries(keys.map((k) => [k, String(b[k] ?? "")]));

/** One saveable group of business settings: Save stays off until something changed. */
function useSection(initial: Business, keys: (keyof Business)[], onSaved: (b: Business) => void) {
  const [base, setBase] = useState<Values>(() => pick(initial, keys));
  const [values, setValues] = useState<Values>(() => pick(initial, keys));
  const [state, setState] = useState<{ kind: "idle" | "saving" | "saved" | "error"; message?: string }>({ kind: "idle" });
  const changed = keys.filter((k) => (values[k] ?? "").trim() !== (base[k] ?? "").trim());
  const dirty = changed.length > 0;

  const set = (k: keyof Business, v: string) => {
    setValues((cur) => ({ ...cur, [k]: v }));
    setState((s) => (s.kind === "saving" ? s : { kind: "idle" }));
  };
  const reset = () => { setValues(base); setState({ kind: "idle" }); };

  async function save(e: FormEvent) {
    e.preventDefault();
    const body: Record<string, string | number> = {};
    for (const k of changed) {
      const raw = (values[k] ?? "").trim();
      if (NUMERIC.includes(k)) {
        if (raw === "" || Number.isNaN(Number(raw))) return setState({ kind: "error", message: `Enter a number for ${FIELD_LABEL[k] ?? k}.` });
        body[k] = Number(raw);
      } else body[k] = raw;
    }
    setState({ kind: "saving" });
    try {
      const saved = await api<Business>("/settings/business", { method: "PATCH", body });
      const next = pick(saved, keys);
      setBase(next);
      setValues(next);
      setState({ kind: "saved" });
      onSaved(saved);
    } catch (err) {
      setState({ kind: "error", message: (err as Error).message });
    }
  }
  return { values, set, reset, save, dirty, state };
}
type Section = ReturnType<typeof useSection>;

function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-mut">{hint}</span>}
    </label>
  );
}

function NumberField({ s, k, label, hint, unit, min, max, step = 1 }: { s: Section; k: keyof Business; label: string; hint?: string; unit: string; min: number; max: number; step?: number }) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <input type="number" inputMode="decimal" required min={min} max={max} step={step} className="inp tabular-nums !w-28"
          value={s.values[k] ?? ""} onChange={(e) => s.set(k, e.target.value)} />
        <span className="text-[13px] text-mut">{unit}</span>
      </div>
    </Field>
  );
}

function SaveBar({ s }: { s: Section }) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 sm:px-5 py-3 border-t border-line">
      <button className="btn btn-pri btn-sm" disabled={!s.dirty || s.state.kind === "saving"}>{s.state.kind === "saving" ? "Saving…" : "Save changes"}</button>
      {s.dirty && s.state.kind !== "saving" && <button type="button" className="btn btn-ghost btn-sm" onClick={s.reset}>Discard</button>}
      <span aria-live="polite" className="text-[13px]">
        {s.state.kind === "saved" && <span className="inline-flex items-center gap-1 text-okfg"><Icon name="check" size={15} />Saved</span>}
        {s.state.kind === "error" && <span role="alert" className="text-urgfg">{s.state.message}</span>}
        {s.state.kind === "idle" && s.dirty && <span className="text-mut">Unsaved changes</span>}
      </span>
    </div>
  );
}

function SectionCard({ title, sub, s, children }: { title: string; sub: string; s: Section; children: ReactNode }) {
  return (
    <form onSubmit={s.save} className="card overflow-hidden">
      <div className="px-4 sm:px-5 pt-4">
        <h2 className="font-semibold text-[14px]">{title}</h2>
        <p className="text-[13px] text-mut mt-0.5">{sub}</p>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
      <SaveBar s={s} />
    </form>
  );
}

function BusinessTab({ business, states, onSaved }: { business: Business; states: string[]; onSaved: (b: Business) => void }) {
  const s = useSection(business, BUSINESS_KEYS, onSaved);
  const v = s.values;
  const text = (k: keyof Business) => ({ value: v[k] ?? "", onChange: (e: { target: { value: string } }) => s.set(k, e.target.value) });
  return (
    <SectionCard s={s} title="Bill details" sub="Printed on every bill and statement. New clients start with these payment terms.">
      <div className="grid md:grid-cols-2 gap-x-5 gap-y-4">
        <Field label="Legal name"><input className="inp" maxLength={160} placeholder="As registered for GST" {...text("legalName")} /></Field>
        <Field label="GSTIN" hint="15 characters. Leave empty if the farm is not registered.">
          <input className="inp font-mono uppercase" maxLength={15} placeholder="27ABCDE1234F1Z5" autoComplete="off"
            pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]" title="15 characters, like 27ABCDE1234F1Z5" {...text("gstin")} />
        </Field>
        <Field label="Address" className="md:col-span-2"><textarea className="inp" rows={2} maxLength={500} {...text("address")} /></Field>
        <Field label="State" hint="Decides CGST + SGST or IGST on each bill.">
          <select className="inp" {...text("state")}>
            <option value="">Choose a state</option>
            {states.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bill prefix" hint="Bills are numbered prefix / year / number.">
            <input className="inp font-mono uppercase" required maxLength={10} pattern="[A-Za-z0-9][A-Za-z0-9/\-]{0,9}" title='Letters, digits, "-" or "/"' {...text("billPrefix")} />
          </Field>
          <Field label="Default HSN" hint="4 to 8 digits.">
            <input className="inp font-mono" inputMode="numeric" maxLength={8} pattern="\d{4,8}" title="4 to 8 digits" placeholder="3926" {...text("hsnDefault")} />
          </Field>
        </div>
        <NumberField s={s} k="defaultGstRate" label="GST rate" unit="%" min={0} max={28} step={0.01} />
        <NumberField s={s} k="paymentTermsDays" label="Payment terms" unit="days after the bill date" min={0} max={180} hint="0 means payment is due on the bill date." />
        <Field label="Bank details" hint="Account name, number, IFSC and branch, as they should print.">
          <textarea className="inp" rows={3} maxLength={500} {...text("bankDetails")} />
        </Field>
        <Field label="UPI id" hint="Printed on bills so clients can pay by UPI.">
          <input className="inp font-mono" placeholder="name@bank" autoComplete="off" {...text("upi")} />
        </Field>
      </div>
    </SectionCard>
  );
}

function DefaultsTab({ business, onSaved }: { business: Business; onSaved: (b: Business) => void }) {
  const s = useSection(business, DEFAULT_KEYS, onSaved);
  return (
    <SectionCard s={s} title="Defaults & alerts" sub="Starting values and the points at which the app raises a notification.">
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-5">
        <NumberField s={s} k="dueDateDefaultDays" label="Due date default" unit="days after the order date" min={1} max={60} hint="A new order's due date starts here; it can be changed per order." />
        <NumberField s={s} k="dueSoonDays" label="Due soon" unit="days before the due date" min={0} max={30} hint="Open orders this close to their due date are flagged." />
        <NumberField s={s} k="harvestWaitMinutes" label="Harvest wait" unit="minutes" min={5} max={1440} hint="A finished plate left on the printer longer than this raises an alert." />
        <NumberField s={s} k="filamentCountDays" label="Filament count reminder" unit="days since the last count" min={1} max={90} hint="Reminds the team to count the filament on the shelf." />
        <NumberField s={s} k="filamentSafetyPct" label="Filament safety" unit="% extra" min={0} max={100} hint="Added on top of the planned need when working out what to buy." />
        <Field label="WhatsApp tag" hint="A message whose first line starts with this tag becomes a draft order. Starts with #, no spaces.">
          <input className="inp font-mono !w-44" required maxLength={20} pattern="#\S{1,19}" title="Starts with # and has no spaces" value={s.values.whatsappTag ?? ""} onChange={(e) => s.set("whatsappTag", e.target.value)} />
        </Field>
      </div>
    </SectionCard>
  );
}

function LocationsTab({ data, reload }: { data: Settings; reload: () => Promise<void> }) {
  const [edit, setEdit] = useState<Location | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeCount = data.locations.filter((l) => l.active).length;

  async function act(p: Promise<unknown>, done: string) {
    setError(""); setNotice("");
    try { await p; setNotice(done); } catch (err) { setError((err as Error).message); }
    await reload();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get("name") ?? "").trim(),
      city: String(f.get("city") ?? "").trim(),
      deliveryDays: Number(f.get("deliveryDays")),
      courier: String(f.get("courier")),
      autoDelivered: f.get("autoDelivered") === "on",
      opensAt: String(f.get("opensAt")),
      closesAt: String(f.get("closesAt")),
      packingBufferDays: Number(f.get("packingBufferDays")),
      // the default can only be moved to another location, never just removed
      ...(f.get("isDefault") === "on" ? { isDefault: true } : {}),
    };
    setBusy(true); setFormError("");
    try {
      if (edit === "new") await api("/settings/locations", { method: "POST", body });
      else if (edit) await api(`/settings/locations/${edit.id}`, { method: "PATCH", body });
      setNotice(edit === "new" ? `Added ${body.name}.` : `Saved ${body.name}.`);
      setError("");
      setEdit(null);
      await reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const open = (l: Location | "new") => { setFormError(""); setEdit(l); };
  const cur = edit && edit !== "new" ? edit : null;

  return (
    <>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-start gap-3 px-4 sm:px-5 pt-4 pb-3">
          <div className="flex-1 min-w-[220px]">
            <h2 className="font-semibold text-[14px]">Locations</h2>
            <p className="text-[13px] text-mut mt-0.5">
              {data.multiLocation
                ? "With more than one active location, printers, the plan, filament, stock and parcels each show a location choice."
                : "With a single location the app hides location filters, labels and choices everywhere. Adding a second one turns them on."}
            </p>
          </div>
          <button className="btn btn-pri btn-sm" onClick={() => open("new")}><Icon name="plus" size={15} />Add location</button>
        </div>
        {error && <div role="alert" className="mx-4 sm:mx-5 mb-3 rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg">{error}</div>}
        {notice && !error && <div aria-live="polite" className="mx-4 sm:mx-5 mb-3 rounded-lg border border-ok/40 bg-ok/10 px-3 py-2 text-[13px] text-okfg">{notice}</div>}
        <div className="overflow-x-auto border-t border-line">
          <table className="tbl w-full min-w-[760px]">
            <thead>
              <tr><th>Location</th><th>Delivery</th><th>Courier</th><th>Working hours</th><th>Packing buffer</th><th>Status</th><th className="text-right">Actions</th></tr>
            </thead>
            <tbody>
              {data.locations.map((l) => (
                <tr key={l.id} className={l.active ? "" : "opacity-60"}>
                  <td>
                    <div className="font-semibold flex items-center gap-2">{l.name}{l.isDefault && <span className="pill pill-pri">Default</span>}</div>
                    <div className="text-[12.5px] text-mut">{l.city || "No city set"}</div>
                  </td>
                  <td className="tabular-nums">{l.deliveryDays} day{l.deliveryDays === 1 ? "" : "s"}</td>
                  <td>
                    <div>{l.courier === "shiprocket" ? "Shiprocket" : "Local delivery"}</div>
                    <div className="text-[12.5px] text-mut">{l.autoDelivered ? "Delivered when logged" : "Delivered when the courier confirms"}</div>
                  </td>
                  <td className="tabular-nums">{l.opensAt} – {l.closesAt}</td>
                  <td className="tabular-nums">{l.packingBufferDays} day{l.packingBufferDays === 1 ? "" : "s"}</td>
                  <td><span className={`pill ${l.active ? "pill-ok" : ""}`}>{l.active ? "Active" : "Switched off"}</span></td>
                  <td>
                    <div className="flex justify-end gap-3 text-xs font-semibold whitespace-nowrap">
                      {l.active && !l.isDefault && (
                        <button className="text-pri hover:underline" onClick={() => act(api(`/settings/locations/${l.id}`, { method: "PATCH", body: { isDefault: true } }), `${l.name} is now the default location.`)}>Make default</button>
                      )}
                      <button className="text-pri hover:underline" onClick={() => open(l)}>Edit</button>
                      {l.active ? (
                        <button className="text-mut hover:text-urgfg disabled:opacity-40 disabled:hover:text-mut" disabled={l.isDefault || activeCount < 2}
                          title={activeCount < 2 ? "A farm needs at least one active location" : l.isDefault ? "Make another location the default first" : undefined}
                          onClick={() => { if (confirm(`Switch off "${l.name}"? Its history is kept and you can switch it back on.`)) act(api(`/settings/locations/${l.id}`, { method: "DELETE" }), `${l.name} is switched off.`); }}>
                          Switch off
                        </button>
                      ) : (
                        <button className="text-mut hover:text-fg" onClick={() => act(api(`/settings/locations/${l.id}`, { method: "PATCH", body: { active: true } }), `${l.name} is switched on.`)}>Switch on</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {edit && (
        <Modal title={cur ? `Edit ${cur.name}` : "Add location"} onClose={() => setEdit(null)}>
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name"><input name="name" required minLength={2} maxLength={60} defaultValue={cur?.name} className="inp" placeholder="e.g. Nagpur unit" /></Field>
              <Field label="City"><input name="city" maxLength={60} defaultValue={cur?.city} className="inp" placeholder="Nagpur" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Delivery days" hint="To your main client area.">
                <input name="deliveryDays" type="number" required min={0} max={60} step={1} defaultValue={cur?.deliveryDays ?? 1} className="inp tabular-nums" />
              </Field>
              <Field label="Packing buffer (days)" hint="Between the last print and dispatch.">
                <input name="packingBufferDays" type="number" required min={0} max={30} step={1} defaultValue={cur?.packingBufferDays ?? 1} className="inp tabular-nums" />
              </Field>
            </div>
            <Field label="Courier">
              <select name="courier" defaultValue={cur?.courier ?? "local"} className="inp">
                <option value="local">Local delivery (own vehicle or local courier)</option>
                <option value="shiprocket">Shiprocket</option>
              </select>
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="autoDelivered" defaultChecked={cur?.autoDelivered ?? true} className="accent-pri w-4 h-4 mt-0.5" />
              <span>Counts as delivered when logged<span className="block text-[12px] text-mut">Use for local parcels with no courier tracking. Leave off to wait for the courier&apos;s delivered status.</span></span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Opens at"><input name="opensAt" type="time" required defaultValue={cur?.opensAt ?? "09:00"} className="inp tabular-nums" /></Field>
              <Field label="Closes at"><input name="closesAt" type="time" required defaultValue={cur?.closesAt ?? "21:00"} className="inp tabular-nums" /></Field>
            </div>
            {cur?.isDefault ? (
              <p className="text-[13px] text-mut">This is the default location. To change that, make another location the default.</p>
            ) : (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="isDefault" disabled={!!cur && !cur.active} className="accent-pri w-4 h-4" />
                Make this the default location
              </label>
            )}
            {formError && <p role="alert" className="text-sm text-urgfg">{formError}</p>}
            <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : cur ? "Save location" : "Add location"}</button>
          </form>
        </Modal>
      )}
    </>
  );
}

function ConnectionsTab({ list, error }: { list: Connection[] | null; error: string }) {
  if (error) return <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>;
  if (!list) return <div className="h-64 rounded-[10px] bg-s1 animate-pulse" />;
  return (
    <div className="card overflow-hidden">
      <div className="px-4 sm:px-5 pt-4 pb-3">
        <h2 className="font-semibold text-[14px]">Connections</h2>
        <p className="text-[13px] text-mut mt-0.5">Every outside service LayerOne can work with, and where each one stands for your farm today.</p>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {list.map((c) => (
          <li key={c.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-5 py-3">
            <span className="chip shrink-0"><Icon name={CONN_ICON[c.key] ?? "layers"} size={18} /></span>
            <div className="min-w-0 flex-1 basis-[240px]">
              <div className="font-semibold text-[13.5px]">{c.name}<span className="font-normal text-mut"> · {c.usedFor}</span></div>
              <div className="text-[13px] text-mut mt-0.5">
                {c.note}
                {c.lastSeenAt && <span> · last seen {new Date(c.lastSeenAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>}
              </div>
            </div>
            <span className={`pill ${CONN_STATUS[c.status].pill}`}>
              {c.status === "connected" && <span className="dot dot-ok" />}
              {CONN_STATUS[c.status].label}
            </span>
            <span className="w-[84px] text-right">
              {c.href && <Link href={c.href} className="inline-flex items-center gap-1 text-xs font-semibold text-pri hover:underline">Manage<Icon name="arrow" size={13} /></Link>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Kpi({ icon, value, label, tone }: { icon: string; value: ReactNode; label: string; tone?: "att" | "ok" }) {
  return (
    <div className="card p-3.5 flex items-center gap-4">
      <span className={`chip ${tone === "att" ? "!bg-att/15 !text-attfg" : tone === "ok" ? "!bg-ok/12 !text-okfg" : ""}`}><Icon name={icon} size={19} /></span>
      <div className="min-w-0">
        <div className="font-semibold text-xl leading-none tabular-nums truncate">{value}</div>
        <div className="text-xs text-mut mt-1.5 truncate">{label}</div>
      </div>
    </div>
  );
}

export default function SettingsView() {
  // useSearchParams needs a Suspense boundary
  return <Suspense fallback={null}><SettingsScreen /></Suspense>;
}

function SettingsScreen() {
  const { session } = useSession();
  const isAdmin = session.user.role === "tenant_admin";
  const modules = session.tenant?.modules ?? [];
  const hasCalendar = modules.includes("calendar") && modules.includes("printing");
  const tabs = TABS.filter((t) => t.key !== "calendar" || hasCalendar);
  /** ?tab=calendar opens that tab. */
  const wanted = useSearchParams().get("tab");

  const [data, setData] = useState<Settings | null>(null);
  const [states, setStates] = useState<string[]>([]);
  const [conns, setConns] = useState<Connection[] | null>(null);
  const [error, setError] = useState("");
  const [connError, setConnError] = useState("");
  const [tab, setTab] = useState<Tab>(() => tabs.find((t) => t.key === wanted)?.key ?? "business");

  const load = useCallback(
    () => api<Settings>("/settings").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)),
    [],
  );
  useEffect(() => {
    if (!isAdmin) return;
    load();
    api<string[]>("/settings/states").then(setStates).catch((e) => setError(e.message));
    api<Connection[]>("/settings/connections").then(setConns).catch((e) => setConnError(e.message));
  }, [isAdmin, load]);

  // the manager runs the calendar day to day, so those settings are open to them
  if (!isAdmin && session.user.role === "manager" && hasCalendar) {
    return (
      <>
        <PageHeader title="Settings" sub="Calendar" />
        <main className="p-4 sm:p-6 flex flex-col gap-4 w-full"><CalendarTab /></main>
      </>
    );
  }

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Settings" />
        <main className="p-4 sm:p-6 w-full">
          <div className="card p-8 text-center">
            <span className="chip mx-auto !w-12 !h-12"><Icon name="shield" size={24} /></span>
            <h2 className="font-semibold text-lg mt-4">Only the farm&apos;s admin can change settings</h2>
            <p className="text-mut mt-1 max-w-md mx-auto">Bill details, locations, defaults and connections are managed by the owner of {session.tenant?.name ?? "your farm"}. Ask them if something needs changing.</p>
            <Link href="/app" className="btn mt-5 inline-flex">Back to Home</Link>
          </div>
        </main>
      </>
    );
  }

  const onSaved = (business: Business) => setData((d) => (d ? { ...d, business } : d));
  const missing = data ? BILL_REQUIRED.filter((k) => !String(data.business[k]).trim()).length : 0;
  const active = data?.locations.filter((l) => l.active).length ?? 0;
  const live = conns?.filter((c) => c.status === "connected").length ?? 0;
  const usable = conns?.filter((c) => c.status !== "not_available").length ?? 0;

  return (
    <>
      <PageHeader title="Settings" sub={session.tenant?.name} />
      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        {error && <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>}
        {!data && !error && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[70px] rounded-[10px] bg-s1 animate-pulse" />)}</div>
            <div className="h-80 rounded-[10px] bg-s1 animate-pulse" />
          </>
        )}

        {data && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi icon="bill" tone={missing ? "att" : "ok"} value={missing ? `${missing} missing` : "Complete"} label="Bill details" />
              <Kpi icon="truck" value={active} label={`Active location${active === 1 ? "" : "s"}${data.multiLocation ? "" : " · choices hidden"}`} />
              <Kpi icon="clock" value={`+${data.business.dueDateDefaultDays} days`} label="Due date default" />
              <Kpi icon="layers" value={conns ? `${live} of ${usable}` : "–"} label="Available connections live" />
            </div>

            <div role="tablist" aria-label="Settings sections" className="flex gap-1 p-1 rounded-xl bg-s1 border border-line overflow-x-auto self-start max-w-full">
              {tabs.map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                  className={`h-8 px-3 rounded-lg text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${tab === t.key ? "bg-pri text-priink" : "text-mut hover:text-fg"}`}>
                  <Icon name={t.icon} size={15} />{t.label}
                </button>
              ))}
            </div>

            {/* every tab stays mounted so unsaved edits survive switching tabs */}
            <div role="tabpanel" hidden={tab !== "business"}><BusinessTab business={data.business} states={states} onSaved={onSaved} /></div>
            <div role="tabpanel" hidden={tab !== "locations"}><LocationsTab data={data} reload={load} /></div>
            <div role="tabpanel" hidden={tab !== "defaults"}><DefaultsTab business={data.business} onSaved={onSaved} /></div>
            {/* loaded only when opened: it makes its own requests */}
            {tab === "calendar" && <div role="tabpanel"><CalendarTab /></div>}
            <div role="tabpanel" hidden={tab !== "connections"}><ConnectionsTab list={conns} error={connError} /></div>
          </>
        )}
      </main>
    </>
  );
}
