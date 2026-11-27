"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthShell, SlowNotice } from "@/components/auth-shell";
import { api, type Session } from "@/lib/api";
import { homeFor } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      // the server answers with the session cookie; no token is kept here
      const res = await api<Session>("/auth/login", {
        method: "POST",
        body: { email: f.get("email"), password: f.get("password") },
      });
      router.replace(homeFor(res));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your farm."
      footer={<>New to LayerOne? <Link href="/signup" className="text-pri font-semibold hover:underline">Start a free trial</Link></>}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Email</span>
          <input name="email" type="email" required autoComplete="email" autoFocus className="inp" placeholder="you@farm.in" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Password</span>
          <input name="password" type="password" required autoComplete="current-password" className="inp" placeholder="••••••••" />
        </label>
        <Link href="/forgot-password" className="text-sm text-pri hover:underline self-end -mt-2">Forgot password?</Link>
        {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
        <button className="btn btn-pri btn-lg mt-2" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <SlowNotice waiting={busy} />
      </form>
    </AuthShell>
  );
}
