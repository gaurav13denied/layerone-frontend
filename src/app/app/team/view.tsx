"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CopyLink, SlowNotice } from "@/components/auth-shell";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import { api, ROLE_LABEL, type Role } from "@/lib/api";
import { useSession } from "@/lib/session";

interface Member {
  id: string; name: string; email: string; phone: string; role: Role; active: boolean; lastLoginAt: string | null;
  invitePending: boolean; inviteExpiresAt: string | null;
}

/** What the server says about an invitation. `link` is present only when it was not emailed. */
interface InviteResult { emailed: boolean; emailFailed: boolean; expiresAt: string; link?: string }
type Shown = InviteResult & { name: string; email: string };

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function statusOf(m: Member) {
  if (!m.active) return { label: "Deactivated", pill: "" };
  if (!m.invitePending) return { label: "Active", pill: "pill-ok" };
  return m.inviteExpiresAt ? { label: "Invited", pill: "pill-info" } : { label: "Invite expired", pill: "pill-att" };
}

const ROLES: { role: Role; hint: string }[] = [
  { role: "tenant_admin", hint: "Everything, including team and settings" },
  { role: "manager", hint: "Orders, plan, printing, delivery and reports" },
  { role: "operator", hint: "Printing, harvest and filament" },
  { role: "packer", hint: "Online orders, parcels and delivery" },
  { role: "accountant", hint: "Billing, price list and reports" },
];

export default function TeamPage() {
  const { session, openAccount } = useSession();
  const [team, setTeam] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<"invite" | "password" | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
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
    const body = { name: String(f.get("name")), email: String(f.get("email")), role: f.get("role") };
    try {
      if (adding === "invite") {
        const res = await api<InviteResult>("/users/invite", { method: "POST", body });
        setShown({ ...res, name: body.name, email: body.email.toLowerCase() });
      } else {
        await api("/users", { method: "POST", body: { ...body, password: f.get("password") } });
      }
      setAdding(null);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function resend(m: Member) {
    setError("");
    try {
      const res = await api<InviteResult>(`/users/${m.id}/invite/resend`, { method: "POST" });
      setShown({ ...res, name: m.name, email: m.email });
    } catch (err) {
      setError((err as Error).message);
    }
    load();
  }

  const open = (kind: "invite" | "password") => { setFormError(""); setAdding(kind); };

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Team & roles">
          <button className="btn btn-ghost btn-sm" onClick={openAccount}>Change my password</button>
        </PageHeader>
        <p className="p-8 text-mut">Only the farm&apos;s admin can manage the team.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Team & roles" sub={team ? `${team.length} ${team.length === 1 ? "person" : "people"} at ${session.tenant!.name}` : undefined}>
        <button className="btn btn-ghost btn-sm" onClick={openAccount}>Change my password</button>
        <button className="btn btn-ghost btn-sm" onClick={() => open("password")}>Add with password</button>
        <button className="btn btn-pri btn-sm" onClick={() => open("invite")}>
          <Icon name="plus" size={17} />Invite person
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
                const status = statusOf(m);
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
                    <td>
                      <span className={`pill ${status.pill}`}>{status.label}</span>
                      {m.invitePending && m.inviteExpiresAt && <div className="text-[12px] text-mut mt-1 whitespace-nowrap">Link works until {shortDate(m.inviteExpiresAt)}</div>}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {!me && m.invitePending && m.active && (
                        <>
                          <button className="btn btn-ghost btn-sm" onClick={() => resend(m)} title="Makes a new link. The old one stops working.">
                            {session.emailAvailable ? "Resend invite" : "New invite link"}
                          </button>
                          <button
                            className="btn btn-ghost btn-sm ml-2 !text-urgfg"
                            onClick={() => { if (confirm(`Cancel the invitation for ${m.name}? Their link stops working.`)) run(api(`/users/${m.id}/invite`, { method: "DELETE" })); }}
                          >
                            Revoke
                          </button>
                        </>
                      )}
                      {!me && !(m.invitePending && m.active) && (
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
        <Modal title={adding === "invite" ? "Invite a person" : "Add with a temporary password"} onClose={() => setAdding(null)}>
          <form onSubmit={add} className="flex flex-col gap-4">
            {adding === "invite" && (
              <p className="text-sm text-mut">
                {session.emailAvailable
                  ? "We email them a link to choose their own password. It works once, for 7 days."
                  : "Email isn't set up yet, so you will get a link to send them yourself. They use it to choose their own password."}
              </p>
            )}
            <label className="flex flex-col gap-1.5"><span className="lbl">Name</span>
              <input name="name" required minLength={2} autoFocus className="inp" /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Email (their login)</span>
              <input name="email" type="email" required className="inp" autoComplete="off" /></label>
            <label className="flex flex-col gap-1.5"><span className="lbl">Role</span>
              <select name="role" className="inp" defaultValue="operator">
                {ROLES.map((r) => <option key={r.role} value={r.role}>{ROLE_LABEL[r.role]} – {r.hint}</option>)}
              </select></label>
            {adding === "password" && (
              <label className="flex flex-col gap-1.5"><span className="lbl">Temporary password</span>
                <input name="password" type="password" required minLength={8} className="inp" placeholder="At least 8 characters" autoComplete="new-password" /></label>
            )}
            {formError && <p role="alert" className="text-sm text-urgfg">{formError}</p>}
            <button className="btn btn-pri mt-1" disabled={busy}>
              {adding === "invite" ? (busy ? "Inviting…" : "Send invitation") : busy ? "Adding…" : "Add to team"}
            </button>
            <SlowNotice waiting={busy} />
          </form>
        </Modal>
      )}

      {shown && (
        <Modal title={shown.emailed ? "Invitation sent" : "Send this link yourself"} onClose={() => setShown(null)}>
          <div className="flex flex-col gap-4">
            {shown.emailed ? (
              <p className="text-sm">We emailed the invitation to <b>{shown.email}</b>. The link works once, until {shortDate(shown.expiresAt)}.</p>
            ) : (
              <>
                <p className="text-sm">
                  <b>No email was sent</b> ({shown.emailFailed ? "sending it failed" : "email isn't set up yet"}). Copy this link and send it to {shown.name} yourself, for example on WhatsApp.
                </p>
                {shown.link && <CopyLink link={shown.link} />}
                <p className="text-[13px] text-mut">
                  The link is shown only this once. Send it only to {shown.name}: whoever has it can set the password. It works once, until {shortDate(shown.expiresAt)}.
                  If you lose it, make a new one from the team list.
                </p>
              </>
            )}
            <button className="btn btn-ghost" onClick={() => setShown(null)}>Done</button>
          </div>
        </Modal>
      )}
    </>
  );
}
