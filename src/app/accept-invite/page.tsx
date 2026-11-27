"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthShell, NewPasswordFields, SlowNotice, readNewPassword, useLinkToken } from "@/components/auth-shell";
import { ROLE_LABEL, api, type Role } from "@/lib/api";

interface Invite { name: string; email: string; role: Role; farm: string }

export default function AcceptInvitePage() {
  const router = useRouter();
  const token = useLinkToken();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    api<Invite>("/auth/invite-info", { method: "POST", body: { token } })
      .then(setInvite)
      .catch((e: Error) => setLoadError(e.message));
  }, [token]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = readNewPassword(new FormData(e.currentTarget));
    if (next.error) return setError(next.error);
    setBusy(true);
    setError("");
    try {
      await api("/auth/accept-invite", { method: "POST", body: { token, password: next.password } });
      router.replace("/app");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const problem = token === "" ? "This link is incomplete. Ask your farm admin to send it again." : loadError;

  return (
    <AuthShell
      title={invite ? `Join ${invite.farm}` : "Your invitation"}
      subtitle={invite ? `${invite.name}, you were invited as ${ROLE_LABEL[invite.role]}.` : "Set a password to join your farm."}
      footer={<>Already joined? <Link href="/login" className="text-pri font-semibold hover:underline">Sign in</Link></>}
    >
      {problem ? (
        <p role="alert" className="text-sm text-urgfg">{problem}</p>
      ) : !invite ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-mut">Checking your invitation…</p>
          <SlowNotice waiting />
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="lbl">You will sign in with</span>
            <input name="username" type="email" readOnly value={invite.email} autoComplete="username" className="inp text-mut" />
          </label>
          <NewPasswordFields label="Password" autoFocus />
          {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
          <button className="btn btn-pri btn-lg mt-2" disabled={busy}>{busy ? "Joining…" : "Set password and join"}</button>
          <SlowNotice waiting={busy} />
        </form>
      )}
    </AuthShell>
  );
}
