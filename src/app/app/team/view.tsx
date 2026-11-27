"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import { api, ROLE_LABEL, type Role } from "@/lib/api";
import { useSession } from "@/lib/session";

interface Member {
  id: string; name: string; email: string; phone: string; role: Role; active: boolean; lastLoginAt: string | null;
}

const ROLES: { role: Role; hint: string }[] = [
  { role: "tenant_admin", hint: "Everything, including team and settings" },
  { role: "manager", hint: "Orders, plan, printing, delivery and reports" },
  { role: "operator", hint: "Printing, harvest and filament" },
  { role: "packer", hint: "Online orders, parcels and delivery" },
  { role: "accountant", hint: "Billing, price list and reports" },
];

export default function TeamPage() {
  const { session } = useSession();
  const [team, setTeam] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const isAdmin = session.user.role === "tenant_admin";

  const load = useCallback(() => {
    api<Member[]>("/users").then(setTeam).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  const run = async (p: Promise<unknown>) => {
    setError("");
    await p.catch((e) => setError(e.message));
    load();
  };

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFormError("");
    try {
      await api("/users", {
        method: "POST",
        body: { name: f.get("name"), email: f.get("email"), role: f.get("role"), password: f.get("password") },
      });
      setAdding(false);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Team & roles" />
        <p className="p-8 text-mut">Only the farm&apos;s admin can manage the team.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Team & roles" sub={team ? `${team.length} people at ${session.tenant!.name}` : undefined}>
        <button className="btn btn-pri btn-sm" onClick={() => { setFormError(""); setAdding(true); }}>
          <Icon name="plus" size={17} />Add person
        </button>
      </PageHeader>

      <main className="p-4 sm:p-6 w-full flex flex-col gap-5">
        {error && <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>}
        <div className="card overflow-x-auto">
          <table className="tbl min-w-[640px]">
            <thead><tr><th>Person</th><th>Role</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
            <tbody>
              {!team && <tr><td colSpan={5} className="text-mut">Loading…</td></tr>}
              {team?.map((m) => {
                const me = m.id === session.user.id;
                return (
                  <tr key={m.id} className={m.active ? "" : "opacity-55"}>
                    <td>
                      <div className="font-semibold">{m.name}{me && <span className="text-mut font-normal"> (you)</span>}</div>
                      <div className="text-[13px] text-mut">{m.email}</div>
                    </td>
                    <td>
                      <select
                        aria-label={`Role for ${m.name}`}
                        className="inp !h-9 !w-auto !text-sm !pr-8"
                        value={m.role}
                        disabled={me}
                        onChange={(e) => run(api(`/users/${m.id}`, { method: "PATCH", body: { role: e.target.value } }))}
                      >
                        {ROLES.map((r) => <option key={r.role} value={r.role}>{ROLE_LABEL[r.role]}</option>)}
                      </select>
                    </td>
                    <td className="text-mut text-sm whitespace-nowrap">
                      {m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Never"}
                    </td>
                    <td><span className={`pill ${m.active ? "pill-ok" : ""}`}>{m.active ? "Active" : "Deactivated"}</span></td>
                    <td className="text-right whitespace-nowrap">
                      {!me && (
                        <>
                          <button className="btn btn-ghost btn-sm" onClick={() => run(api(`/users/${m.id}`, { method: "PATCH", body: { active: !m.active } }))}>
                            {m.active ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            className="btn btn-ghost btn-sm ml-2 !text-urgfg"
                            onClick={() => { if (confirm(`Remove ${m.name} from the team? This can't be undone.`)) run(api(`/users/${m.id}`, { method: "DELETE" })); }}
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <section className="card p-5 sm:p-6">
          <h2 className="font-semibold text-[14px]">What each role can do</h2>
          <dl className="mt-3 grid sm:grid-cols-2 gap-x-8 gap-y-3">
            {ROLES.map((r) => (
              <div key={r.role}>
                <dt className="font-semibold text-sm">{ROLE_LABEL[r.role]}</dt>
                <dd className="text-sm text-mut">{r.hint}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      {adding && (
        <Modal title="Add a team member" onClose={() => setAdding(false)}>
          <form onSubmit={add} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5"><span className="lbl">Name</span>
              <input name="name" required minLength={2} autoFocus className="inp" /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Email (their login)</span>
              <input name="email" type="email" required className="inp" autoComplete="off" /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Role</span>
              <select name="role" className="inp" defaultValue="operator">
                {ROLES.map((r) => <option key={r.role} value={r.role}>{ROLE_LABEL[r.role]} – {r.hint}</option>)}
              </select></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Temporary password</span>
              <input name="password" type="password" required minLength={8} className="inp" placeholder="At least 8 characters" autoComplete="new-password" /></label>
            {formError && <p role="alert" className="text-sm text-urgfg">{formError}</p>}
            <button className="btn btn-pri mt-1" disabled={busy}>{busy ? "Adding…" : "Add to team"}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
