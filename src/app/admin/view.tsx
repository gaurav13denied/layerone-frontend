"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CopyLink } from "@/components/auth-shell";
import { Icon, Logo } from "@/components/icons";
import { Modal } from "@/components/modal";
import { ThemeToggle } from "@/components/theme-toggle";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

interface ModuleDef { key: string; name: string; description: string; core?: boolean }
interface TenantRow {
  id: string; name: string; slug: string; status: "active" | "suspended"; modules: string[];
  subscription: { plan: string; status: string; trialEndsAt?: string };
  createdAt: string; users: number; admin: { name: string; email: string } | null;
}
interface Lead {
  _id: string; name: string; phone: string; email?: string; farmName?: string; printers?: string;
  utm: Record<string, string>; createdAt: string;
}
interface Overview { tenants: number; active: number; suspended: number; users: number; leads: number; newLeads: number }

const PLANS = ["trial", "starter", "growth", "pro"];
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** For a farm admin who is locked out while email is not set up. */
function ResetLink({ tenantId, adminEmail }: { tenantId: string; adminEmail: string }) {
  const [email, setEmail] = useState(adminEmail);
  const [result, setResult] = useState<{ link: string; email: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function make(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await api<{ link: string; email: string }>("/auth/admin/reset-link", { method: "POST", body: { tenantId, email } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={make} className="flex flex-col gap-2">
      <span className="lbl">Locked-out farm admin</span>
      <div className="flex gap-2">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Admin's email" className="inp flex-1 min-w-0" />
        <button className="btn btn-ghost" disabled={busy}>{busy ? "Creating…" : "Create reset link"}</button>
      </div>
      {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
      {result && (
        <>
          <CopyLink link={result.link} />
          <p className="text-[13px] text-mut">
            Shown only now. Send it privately to {result.email}, after checking it is really them: whoever has it can set the password. Works once, for 1 hour.
          </p>
        </>
      )}
    </form>
  );
}

export default function AdminPage() {
  const { session, logout } = useSession();
  const [tab, setTab] = useState<"tenants" | "leads">("tenants");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [modules, setModules] = useState<ModuleDef[]>([]);
  const [tenants, setTenants] = useState<TenantRow[] | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [editing, setEditing] = useState<TenantRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    Promise.all([
      api<Overview>("/admin/overview").then(setOverview),
      api<TenantRow[]>("/admin/tenants").then(setTenants),
      api<Lead[]>("/admin/leads").then(setLeads),
    ]).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
    api<ModuleDef[]>("/admin/modules").then(setModules).catch(() => {});
  }, [load]);

  /** Saves a change to one farm and keeps the open editor in sync. */
  async function patch(t: TenantRow, body: Partial<{ modules: string[]; status: string; plan: string }>) {
    setError("");
    try {
      const res = await api<{ modules: string[]; status: TenantRow["status"] }>(`/admin/tenants/${t.id}`, { method: "PATCH", body });
      setEditing((e) =>
        e && e.id === t.id
          ? { ...e, modules: res.modules, status: res.status, subscription: body.plan ? { ...e.subscription, plan: body.plan } : e.subscription }
          : e,
      );
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFormError("");
    try {
      await api("/admin/tenants", {
        method: "POST",
        body: { farmName: f.get("farmName"), name: f.get("name"), email: f.get("email"), password: f.get("password") },
      });
      setCreating(false);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const stats = overview && [
    { label: "Farms", value: overview.tenants, sub: `${overview.active} active · ${overview.suspended} suspended`, icon: "building" },
    { label: "Users", value: overview.users, sub: "across all farms", icon: "users" },
    { label: "Website leads", value: overview.leads, sub: `${overview.newLeads} new`, icon: "inbox" },
  ];

  return (
    <div className="flex-1 bg-bg min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="px-4 sm:px-8 h-[52px] flex items-center gap-4">
          <Logo size={30} />
          <span className="pill pill-pri">Super admin</span>
          <Link href="/admin/whatsapp" className="btn btn-ghost btn-sm">WhatsApp</Link>
          <span className="ml-auto text-sm text-mut hidden sm:block">{session.user.email}</span>
          <ThemeToggle className="" />
          <button onClick={logout} className="btn btn-ghost btn-sm"><Icon name="logout" size={16} />Log out</button>
        </div>
      </header>

      <main className="p-4 sm:p-6 flex flex-col gap-6">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1">
            <h1 className="font-semibold text-2xl tracking-tight">Platform</h1>
            <p className="text-mut">Every farm on LayerOne, and the modules each one can use.</p>
          </div>
          <button className="btn btn-pri" onClick={() => { setFormError(""); setCreating(true); }}>
            <Icon name="plus" size={18} />New farm
          </button>
        </div>

        {error && <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>}

        <div className="grid sm:grid-cols-3 gap-3">
          {stats?.map((s) => (
            <div key={s.label} className="card p-5">
              <div className="flex justify-between text-mut"><span className="lbl">{s.label}</span><Icon name={s.icon} size={18} /></div>
              <div className="font-semibold text-2xl leading-none tabular-nums mt-4">{s.value}</div>
              <div className="text-sm text-mut mt-1.5">{s.sub}</div>
            </div>
          ))}
        </div>

        <div role="tablist" className="flex gap-1 p-1 rounded-xl bg-s1 border border-line w-max">
          {(["tenants", "leads"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`h-9 px-4 rounded-lg text-sm font-semibold ${tab === t ? "bg-s3 text-fg" : "text-mut hover:text-fg"}`}>
              {t === "tenants" ? "Farms" : `Leads${overview?.newLeads ? ` · ${overview.newLeads}` : ""}`}
            </button>
          ))}
        </div>

        {tab === "tenants" ? (
          <div className="card overflow-x-auto">
            <table className="tbl min-w-[820px]">
              <thead><tr><th>Farm</th><th>Admin</th><th>Plan</th><th>Modules</th><th>Users</th><th>Status</th><th /></tr></thead>
              <tbody>
                {!tenants && <tr><td colSpan={7} className="text-mut">Loading…</td></tr>}
                {tenants?.length === 0 && <tr><td colSpan={7} className="text-mut">No farms yet. Create the first one.</td></tr>}
                {tenants?.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="font-semibold">{t.name}</div>
                      <div className="text-[13px] text-mut">Joined {date(t.createdAt)}</div>
                    </td>
                    <td>
                      <div>{t.admin?.name ?? "–"}</div>
                      <div className="text-[13px] text-mut">{t.admin?.email}</div>
                    </td>
                    <td><span className="pill capitalize">{t.subscription.plan}</span></td>
                    <td className="tabular-nums">{t.modules.length} <span className="text-mut">/ {modules.length || "–"}</span></td>
                    <td className="tabular-nums">{t.users}</td>
                    <td><span className={`pill ${t.status === "active" ? "pill-ok" : "pill-urg"}`}>{t.status === "active" ? "Active" : "Suspended"}</span></td>
                    <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setEditing(t)}>Manage</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="tbl min-w-[760px]">
              <thead><tr><th>Name</th><th>Contact</th><th>Farm</th><th>Printers</th><th>Source</th><th>Received</th></tr></thead>
              <tbody>
                {leads.length === 0 && <tr><td colSpan={6} className="text-mut">No demo requests yet. They appear here when someone fills in the form on the website.</td></tr>}
                {leads.map((l) => (
                  <tr key={l._id}>
                    <td className="font-semibold">{l.name}</td>
                    <td><div>{l.phone}</div><div className="text-[13px] text-mut">{l.email}</div></td>
                    <td>{l.farmName || "–"}</td>
                    <td>{l.printers || "–"}</td>
                    <td className="text-sm text-mut">{[l.utm?.utm_source, l.utm?.utm_campaign].filter(Boolean).join(" · ") || "Direct"}</td>
                    <td className="text-sm text-mut whitespace-nowrap">{date(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {editing && (
        <Modal title={editing.name} onClose={() => setEditing(null)}>
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="lbl">Plan</span>
                <select className="inp capitalize" value={editing.subscription.plan} onChange={(e) => patch(editing, { plan: e.target.value })}>
                  {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="lbl">Account</span>
                <button
                  className={`btn ${editing.status === "active" ? "btn-ghost !text-urgfg" : "btn-pri"}`}
                  onClick={() => patch(editing, { status: editing.status === "active" ? "suspended" : "active" })}
                >
                  {editing.status === "active" ? "Suspend farm" : "Reactivate farm"}
                </button>
              </div>
            </div>

            <ResetLink key={editing.id} tenantId={editing.id} adminEmail={editing.admin?.email ?? ""} />

            <div>
              <div className="lbl">Modules this farm can use</div>
              <ul className="mt-2 divide-y divide-line">
                {modules.map((m) => {
                  const on = editing.modules.includes(m.key);
                  return (
                    <li key={m.key} className="flex items-center gap-4 py-3">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm">{m.name}{m.core && <span className="ml-2 pill !h-5 !text-[10.5px]">Always on</span>}</div>
                        <div className="text-[13px] text-mut">{m.description}</div>
                      </div>
                      <button
                        role="switch"
                        aria-checked={on}
                        aria-label={m.name}
                        disabled={m.core}
                        onClick={() => patch(editing, { modules: on ? editing.modules.filter((k) => k !== m.key) : [...editing.modules, m.key] })}
                        className={`relative w-11 h-6 rounded-full flex-none transition-colors disabled:opacity-60 ${on ? "bg-pri" : "bg-s3"}`}
                      >
                        <i className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform ${on ? "translate-x-5 bg-priink" : "bg-mut"}`} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </Modal>
      )}

      {creating && (
        <Modal title="New farm" onClose={() => setCreating(false)}>
          <form onSubmit={create} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5"><span className="lbl">Farm name</span>
              <input name="farmName" required minLength={2} autoFocus className="inp" /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Admin&apos;s name</span>
              <input name="name" required minLength={2} className="inp" /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Admin&apos;s email</span>
              <input name="email" type="email" required className="inp" autoComplete="off" /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Temporary password</span>
              <input name="password" type="password" required minLength={8} className="inp" placeholder="At least 8 characters" autoComplete="new-password" /></label>
            {formError && <p role="alert" className="text-sm text-urgfg">{formError}</p>}
            <p className="text-sm text-mut">The farm starts on a 14-day trial with every module on. You can change modules after creating it.</p>
            <button className="btn btn-pri" disabled={busy}>{busy ? "Creating…" : "Create farm"}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
