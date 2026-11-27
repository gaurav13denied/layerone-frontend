"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell, SlowNotice } from "@/components/auth-shell";
import { api } from "@/lib/api";

interface Reply { message: string; emailAvailable?: boolean }

export default function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      setReply(await api<Reply>("/auth/forgot-password", { method: "POST", body: { email: f.get("email") } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter the email you sign in with."
      footer={<Link href="/login" className="text-pri font-semibold hover:underline">Back to sign in</Link>}
    >
      {reply ? (
        <div role="status" className="card p-5 flex flex-col gap-2">
          <h2 className="font-semibold">{reply.emailAvailable === false ? "Email isn't set up yet" : "Check your email"}</h2>
          <p className="text-sm text-mut">{reply.message}</p>
          {reply.emailAvailable !== false && <p className="text-sm text-mut">The link works once and expires in 1 hour. Look in your spam folder too.</p>}
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="lbl">Email</span>
            <input name="email" type="email" required autoComplete="email" autoFocus className="inp" placeholder="you@farm.in" />
          </label>
          {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
          <button className="btn btn-pri btn-lg mt-2" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
          <SlowNotice waiting={busy} />
        </form>
      )}
    </AuthShell>
  );
}
