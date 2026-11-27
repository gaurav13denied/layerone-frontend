"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { Icon } from "./icons";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"];

/** "Book a demo" form. Ad click parameters in the URL are saved with the lead. */
export function LeadForm() {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const params = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    for (const k of UTM_KEYS) {
      const v = params.get(k);
      if (v) utm[k] = v;
    }
    const val = (k: string) => String(f.get(k) ?? "").trim() || undefined;
    setState("sending");
    setError("");
    try {
      await api("/leads", {
        method: "POST",
        body: {
          name: val("name"),
          phone: val("phone"),
          email: val("email"),
          farmName: val("farmName"),
          printers: val("printers"),
          utm,
        },
      });
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <div className="card p-8 text-center flex flex-col items-center gap-3">
        <span className="grid place-items-center w-12 h-12 rounded-full bg-pri/15 text-pri">
          <Icon name="check" size={24} />
        </span>
        <h3 className="text-xl font-bold">Thanks, we got it</h3>
        <p className="text-mut">We&apos;ll call you within one working day to set up your demo.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card p-6 sm:p-7 flex flex-col gap-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Your name</span>
          <input name="name" required minLength={2} className="inp" placeholder="Anil Deshpande" autoComplete="name" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Mobile / WhatsApp</span>
          <input name="phone" required minLength={7} type="tel" className="inp" placeholder="+91 98220 41177" autoComplete="tel" />
        </label>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Farm name</span>
          <input name="farmName" className="inp" placeholder="Printhaus 3D" autoComplete="organization" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="lbl">Printers</span>
          <select name="printers" className="inp" defaultValue="">
            <option value="" disabled>How many?</option>
            <option>1–5</option>
            <option>6–15</option>
            <option>16–40</option>
            <option>40+</option>
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="lbl">Email (optional)</span>
        <input name="email" type="email" className="inp" placeholder="you@farm.in" autoComplete="email" />
      </label>
      {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
      <button className="btn btn-pri btn-lg" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Book my demo"}
        <Icon name="arrow" size={18} />
      </button>
      <p className="text-xs text-dim text-center">No spam. We only use this to contact you about LayerOne.</p>
    </form>
  );
}
