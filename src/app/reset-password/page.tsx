"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell, NewPasswordFields, SlowNotice, readNewPassword, useLinkToken } from "@/components/auth-shell";
import { api } from "@/lib/api";

export default function ResetPasswordPage() {
  const token = useLinkToken();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = readNewPassword(new FormData(e.currentTarget));
    if (next.error) return setError(next.error);
    setBusy(true);
    setError("");
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, password: next.password } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="This signs you out on every device."
      footer={<Link href="/login" className="text-pri font-semibold hover:underline">Back to sign in</Link>}
    >
      {done ? (
        <div role="status" className="flex flex-col gap-4">
          <p className="text-sm">Your password is changed.</p>
          <Link href="/login" className="btn btn-pri btn-lg">Sign in</Link>
        </div>
      ) : token === "" ? (
        <p role="alert" className="text-sm">
          This link is incomplete. <Link href="/forgot-password" className="text-pri font-semibold hover:underline">Ask for a new one</Link>.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <NewPasswordFields autoFocus />
          {error && (
            <p role="alert" className="text-sm text-urgfg">
              {error} {error.includes("expired") && <Link href="/forgot-password" className="underline">Get a new link</Link>}
            </p>
          )}
          <button className="btn btn-pri btn-lg mt-2" disabled={busy || !token}>{busy ? "Saving…" : "Set new password"}</button>
          <SlowNotice waiting={busy} />
        </form>
      )}
    </AuthShell>
  );
}
