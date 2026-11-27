"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";

/** Where Google sends the owner back after sign-in. Hands the one-time code to the API. */
export default function GoogleReturnView() {
  const router = useRouter();
  const [error, setError] = useState("");
  /** The code works once, and development mode runs effects twice. */
  const sent = useRef<Promise<unknown> | null>(null);

  useEffect(() => {
    if (!sent.current) {
      const query = new URLSearchParams(window.location.search);
      const code = query.get("code");
      const state = query.get("state");
      const refused = query.get("error");
      // the code should not stay in the address bar or in history
      window.history.replaceState(null, "", window.location.pathname);
      sent.current =
        code && state
          ? api("/calendar/google/finish", { method: "POST", body: { code, state } })
          : Promise.reject(new Error(refused === "access_denied" ? "You did not allow access, so nothing was connected." : "There is no Google sign-in to finish here."));
    }
    let gone = false;
    sent.current.then(
      () => { if (!gone) router.replace("/app/settings?tab=calendar"); },
      (e: Error) => { if (!gone) setError(e.message); },
    );
    return () => { gone = true; };
  }, [router]);

  return (
    <>
      <PageHeader title="Google Calendar" />
      <main className="p-4 sm:p-6 w-full">
        <div className="card p-8 max-w-lg mx-auto text-center flex flex-col items-center gap-4">
          {error ? (
            <>
              <p role="alert" className="text-sm text-urgfg">{error}</p>
              <Link href="/app/settings?tab=calendar" className="btn btn-pri">Back to Calendar settings</Link>
            </>
          ) : (
            <p role="status" className="text-sm text-mut">Connecting your Google Calendar…</p>
          )}
        </div>
      </main>
    </>
  );
}
