"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/icons";
import { api, token, type ApiError, type Session } from "./api";

const Ctx = createContext<{ session: Session; logout: () => void } | null>(null);

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionGate>");
  return v;
}

/** Where a signed-in user belongs. */
export const homeFor = (s: Session) => (s.user.role === "super_admin" ? "/admin" : "/app");

/**
 * Loads the signed-in user before showing anything. `area` says who the
 * section is for; the wrong kind of user is sent to their own home.
 */
export function SessionGate({ area, children }: { area: "tenant" | "admin"; children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [attempt, setAttempt] = useState(0);

  const logout = useCallback(() => {
    token.clear();
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    if (!token.get()) {
      router.replace("/login");
      return;
    }
    api<Session>("/auth/me")
      .then((s) => {
        const isAdmin = s.user.role === "super_admin";
        if ((area === "admin") !== isAdmin) router.replace(homeFor(s));
        else setSession(s);
      })
      .catch((e: ApiError) => {
        // Only a rejected session signs the person out. If the server is
        // merely unreachable (restart, network blip), keep the session and retry.
        if (e.status === 401 || e.status === 403) {
          token.clear();
          router.replace("/login");
        } else {
          setTimeout(() => setAttempt((n) => n + 1), 3000);
        }
      });
  }, [area, router, attempt]);

  if (!session) {
    return (
      <div className="flex-1 grid place-items-center bg-bg">
        <div className="pulse-dot">
          <Logo size={40} />
        </div>
      </div>
    );
  }
  return <Ctx.Provider value={{ session, logout }}>{children}</Ctx.Provider>;
}
