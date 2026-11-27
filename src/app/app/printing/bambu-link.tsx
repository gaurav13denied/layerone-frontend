"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";

type Reply = { step: "code" } | { step: "done"; printers: number };

/**
 * Sign in to a Bambu Lab account from inside the app. Two steps: email and
 * password, then (if Bambu asks) the code it emails. The password goes
 * straight to Bambu through our server and is not stored.
 */
export function BambuLink({ defaultEmail = "", onDone }: { defaultEmail?: string; onDone: (printers: number) => void }) {
  const [step, setStep] = useState<"login" | "code">("login");
  const [email, setEmail] = useState(defaultEmail);
  const [extra, setExtra] = useState<{ label?: string; location?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const res = await api<Reply>("/printer-accounts/bambu/login", { method: "POST", body });
      if (res.step === "code") setStep("code");
      else onDone(res.printers);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const val = (k: string) => String(f.get(k) ?? "").trim() || undefined;
    const more = { label: val("label"), location: val("location") };
    setExtra(more);
    void send({ email, password: String(f.get("password") ?? ""), ...more });
  }

  function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").trim();
    void send({ email, code, ...extra });
  }

  if (step === "code") {
    return (
      <form onSubmit={verify} className="flex flex-col gap-4">
        <div className="rounded-lg border border-line bg-s2 px-3.5 py-3 text-[13px]">
          Bambu Lab emailed a login code to <b>{email}</b>. Enter it below.
        </div>
        <label className="flex flex-col gap-1.5"><span className="lbl">Code from the email</span>
          <input name="code" required inputMode="numeric" autoComplete="one-time-code" autoFocus className="inp font-mono tracking-widest" placeholder="123456" /></label>
        {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => { setStep("login"); setError(""); }}>Back</button>
          <button className="btn btn-pri flex-1" disabled={busy}>{busy ? "Checking…" : "Connect printers"}</button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={login} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5"><span className="lbl">Bambu account email</span>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="inp" placeholder="you@farm.in" autoComplete="off" /></label>
      <label className="flex flex-col gap-1.5"><span className="lbl">Bambu password</span>
        <input name="password" type="password" required className="inp" autoComplete="off" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5"><span className="lbl">Name (optional)</span>
          <input name="label" className="inp" placeholder="Bambu · Pune" /></label>
        <label className="flex flex-col gap-1.5"><span className="lbl">Location (optional)</span>
          <input name="location" className="inp" placeholder="Pune" /></label>
      </div>
      <p className="flex gap-2 text-[12.5px] text-mut">
        <Icon name="shield" size={15} />
        <span>Your password is sent to Bambu Lab to sign in and is not saved. We keep only an encrypted access token, and only read printer status. We never start or stop a print.</span>
      </p>
      {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
      <button className="btn btn-pri" disabled={busy}>{busy ? "Signing in to Bambu…" : "Sign in and fetch printers"}</button>
    </form>
  );
}
