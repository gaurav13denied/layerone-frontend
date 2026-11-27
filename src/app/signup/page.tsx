"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthShell, SlowNotice } from "@/components/auth-shell";
import { api, type Session } from "@/lib/api";

export default function SignupPage() {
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
      await api<Session>("/auth/register", {
        method: "POST",
        body: {
          farmName: f.get("farmName"),
          name: f.get("name"),
          email: f.get("email"),
          password: f.get("password"),
        },
      });
      router.replace("/app");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Start your free trial"
      subtitle="14 days, every module, no card needed."
      footer={<>Already have an account? <Link href="/login" className="text-pri font-semibold hover:underline">Log in</Link></>}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Farm / business name</span>
          <input name="farmName" required minLength={2} autoFocus className="inp" placeholder="Printhaus 3D" autoComplete="organization" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Your name</span>
          <input name="name" required minLength={2} className="inp" placeholder="Anil Deshpande" autoComplete="name" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Email</span>
          <input name="email" type="email" required className="inp" placeholder="you@farm.in" autoComplete="email" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Password</span>
          <input name="password" type="password" required minLength={8} className="inp" placeholder="At least 8 characters" autoComplete="new-password" />
        </label>
        {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
        <button className="btn btn-pri btn-lg mt-2" disabled={busy}>{busy ? "Creating your farm…" : "Create my farm"}</button>
        <SlowNotice waiting={busy} />
      </form>
    </AuthShell>
  );
}
