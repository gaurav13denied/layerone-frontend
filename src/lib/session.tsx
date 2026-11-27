"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { NewPasswordFields, SlowNotice, readNewPassword } from "@/components/auth-shell";
import { Icon, Logo } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api, type ApiError, type Session } from "./api";

const Ctx = createContext<{ session: Session; logout: () => void; openAccount: () => void } | null>(null);

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionGate>");
  return v;
}

/** Where a signed-in user belongs. */
export const homeFor = (s: Session) => (s.user.role === "super_admin" ? "/admin" : "/app");

/** The signed-in person changes their own password. Their other devices are signed out. */
function ChangePassword({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const next = readNewPassword(f);
    if (next.error) return setError(next.error);
    setBusy(true);
    setError("");
    try {
      await api("/auth/change-password", {
        method: "POST",
        body: { currentPassword: f.get("currentPassword"), newPassword: next.password },
      });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Change password" onClose={onClose}>
      {done ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm">Your password is changed. You stay signed in here; every other device has been signed out.</p>
          <button className="btn btn-pri" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="lbl">Current password</span>
            <input name="currentPassword" type="password" required autoFocus autoComplete="current-password" className="inp" />
          </label>
          <NewPasswordFields />
          {error && <p role="alert" className="text-sm text-urgfg">{error}</p>}
          <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
        </form>
      )}
    </Modal>
  );
}

const dismissKey = (userId: string) => `layerone.verify-dismissed.${userId}`;

/** A reminder only: nothing is blocked. Shown only when the server can send email. */
function VerifyEmailBanner({ session }: { session: Session }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(dismissKey(session.user.id)) === "1";
    } catch {
      return false;
    }
  });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [message, setMessage] = useState("");

  if (hidden || !session.emailAvailable || session.user.emailVerified !== false) return null;

  async function resend() {
    setState("sending");
    setMessage("");
    try {
      const res = await api<{ alreadyVerified: boolean }>("/auth/resend-verification", { method: "POST" });
      setState("sent");
      setMessage(res.alreadyVerified ? "Your email is already confirmed." : "Sent. Check your inbox and spam folder.");
    } catch (e) {
      setState("idle");
      setMessage((e as Error).message);
    }
  }

  function dismiss() {
    setHidden(true);
    try {
      sessionStorage.setItem(dismissKey(session.user.id), "1");
    } catch {
      /* it just shows again next time */
    }
  }

  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 border-b border-line bg-pri/10 text-[13px]">
      <span className="flex-1 min-w-[200px]">
        Please confirm your email address, <b>{session.user.email}</b>.{message && <span className="text-mut"> {message}</span>}
      </span>
      {state !== "sent" && (
        <button className="btn btn-ghost btn-sm" onClick={resend} disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Send the link again"}
        </button>
      )}
      <button onClick={dismiss} aria-label="Dismiss" className="grid place-items-center w-7 h-7 rounded-md text-mut hover:bg-s2 hover:text-fg">
        <Icon name="x" size={15} />
      </button>
    </div>
  );
}

/**
 * Loads the signed-in user before showing anything. `area` says who the
 * section is for; the wrong kind of user is sent to their own home.
 */
export function SessionGate({ area, children }: { area: "tenant" | "admin"; children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [account, setAccount] = useState(false);

  const logout = useCallback(() => {
    // only the server can remove the cookie, so say so if it could not be asked
    api("/auth/logout", { method: "POST" }).then(
      () => router.replace("/login"),
      (e: ApiError) => window.alert(`You are still signed in. ${e.message}`),
    );
  }, [router]);
  const openAccount = useCallback(() => setAccount(true), []);
  const closeAccount = useCallback(() => setAccount(false), []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    api<Session>("/auth/me")
      .then((s) => {
        if (gone) return;
        const isAdmin = s.user.role === "super_admin";
        if ((area === "admin") !== isAdmin) router.replace(homeFor(s));
        else setSession(s);
      })
      .catch((e: ApiError) => {
        if (gone) return;
        // Only a rejected session signs the person out. If the server is
        // merely unreachable (waking up, restart, network blip), keep trying.
        if (e.status === 401 || e.status === 403) router.replace("/login");
        else timer = setTimeout(() => setAttempt((n) => n + 1), 3000);
      });
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [area, router, attempt]);

  if (!session) {
    return (
      <div className="flex-1 grid place-items-center bg-bg px-6">
        <div className="flex flex-col items-center gap-4">
          <div className="pulse-dot">
            <Logo size={40} />
          </div>
          <SlowNotice waiting />
        </div>
      </div>
    );
  }
  return (
    <Ctx.Provider value={{ session, logout, openAccount }}>
      <VerifyEmailBanner session={session} />
      {children}
      {account && <ChangePassword onClose={closeAccount} />}
    </Ctx.Provider>
  );
}
