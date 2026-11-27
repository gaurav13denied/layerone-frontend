"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon, Logo } from "./icons";
import { ThemeToggle } from "./theme-toggle";

const POINTS = [
  "A weekly plan for every printer",
  "Plates counted from live printer data",
  "Bills sent on WhatsApp with one tap",
];

/** Two-column frame shared by the login, sign-up and account link pages. */
export function AuthShell({ title, subtitle, children, footer }: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex-1 grid lg:grid-cols-[1fr_1.05fr] bg-bg">
      <div className="flex flex-col px-6 sm:px-12 py-8">
        <div className="flex items-center justify-between"><Link href="/" aria-label="LayerOne home"><Logo /></Link><ThemeToggle /></div>
        <div className="flex-1 flex items-center">
          <div className="w-full max-w-[400px] mx-auto py-10 rise">
            <h1 className="text-[34px] leading-tight font-bold tracking-tight">{title}</h1>
            <p className="text-mut mt-2">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <p className="text-sm text-mut mt-6 text-center">{footer}</p>
          </div>
        </div>
      </div>
      <aside className="hidden lg:flex relative overflow-hidden border-l border-line bg-page p-14 flex-col justify-end">
        <div className="absolute inset-0 glow" />
        <div className="absolute inset-0 grid-lines" />
        <div className="relative max-w-md">
          <p className="text-4xl font-bold tracking-tight leading-[1.1] text-balance">
            From WhatsApp order to paid bill, on one screen.
          </p>
          <ul className="mt-8 flex flex-col gap-3 text-mut">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3">
                <span className="grid place-items-center w-6 h-6 rounded-full bg-pri/15 text-pri">
                  <Icon name="check" size={14} strokeWidth={2.6} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

/** Explains a long wait: the free server sleeps and takes about a minute to start. */
export function SlowNotice({ waiting }: { waiting: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setSlow(true), 5000);
    return () => {
      clearTimeout(id);
      setSlow(false);
    };
  }, [waiting]);
  return (
    <p role="status" className={slow ? "text-sm text-mut text-center" : "sr-only"}>
      {slow ? "Waking up the server. After a quiet spell this can take up to a minute." : ""}
    </p>
  );
}

const onHashChange = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

/**
 * The one-time token from an emailed or copied link (…#token=abc).
 * null until the page is running in the browser, "" if the link has none.
 */
export function useLinkToken() {
  return useSyncExternalStore<string | null>(
    onHashChange,
    () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "",
    () => null,
  );
}

/** New password typed twice. Read it with readNewPassword(). */
export function NewPasswordFields({ label = "New password", autoFocus = false }: { label?: string; autoFocus?: boolean }) {
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="lbl">{label}</span>
        <input name="password" type="password" required minLength={8} maxLength={72} autoFocus={autoFocus} autoComplete="new-password" className="inp" placeholder="At least 8 characters" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="lbl">Type it again</span>
        <input name="confirm" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className="inp" />
      </label>
    </>
  );
}

export function readNewPassword(f: FormData) {
  const password = String(f.get("password") ?? "");
  return { password, error: password === String(f.get("confirm") ?? "") ? "" : "The two passwords are not the same." };
}

/** A one-time link for the signed-in person to pass on, with a copy button. */
export function CopyLink({ link }: { link: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      input.current?.select(); // clipboard blocked: leave it selected for Ctrl+C
    }
  }
  return (
    <div className="flex gap-2">
      <input ref={input} readOnly value={link} aria-label="One-time link" className="inp flex-1 min-w-0" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn btn-pri" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
    </div>
  );
}
