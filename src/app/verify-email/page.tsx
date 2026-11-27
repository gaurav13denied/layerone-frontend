"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell, SlowNotice, useLinkToken } from "@/components/auth-shell";
import { api } from "@/lib/api";

/* A button rather than an automatic call: mail scanners that open links must not use the link up. */
export default function VerifyEmailPage() {
  const token = useLinkToken();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  async function confirm() {
    setState("busy");
    setError("");
    try {
      await api("/auth/verify-email", { method: "POST", body: { token } });
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  return (
    <AuthShell
      title="Confirm your email"
      subtitle="One click and you are done."
      footer={<Link href="/login" className="text-pri font-semibold hover:underline">Go to sign in</Link>}
    >
      {state === "done" ? (
        <div role="status" className="flex flex-col gap-4">
          <p className="text-sm">Thanks, your email address is confirmed.</p>
          <Link href="/app" className="btn btn-pri btn-lg">Open LayerOne</Link>
        </div>
      ) : token === "" ? (
        <p role="alert" className="text-sm">This link is incomplete. Sign in and ask for a new one.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {error && <p role="alert" className="text-sm text-urgfg">{error} Sign in to send yourself a new one.</p>}
          <button className="btn btn-pri btn-lg" onClick={confirm} disabled={!token || state === "busy"}>
            {state === "busy" ? "Confirming…" : "Confirm my email"}
          </button>
          <SlowNotice waiting={state === "busy"} />
        </div>
      )}
    </AuthShell>
  );
}
