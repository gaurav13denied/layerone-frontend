"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner } from "../orders/shared";
import type { ConnectionState } from "./types";

/*
 * Meta's Embedded Signup, as its implementation page describes it: load the
 * Facebook JavaScript SDK, FB.login with the configuration id and
 * response_type "code", and listen for the WA_EMBEDDED_SIGNUP window message
 * that carries the account and phone number ids. The code lasts 5 minutes; our
 * server exchanges it. This component is only rendered when the server says
 * Embedded Signup is configured, so the SDK is never loaded otherwise.
 */

interface FacebookSdk {
  init(options: Record<string, unknown>): void;
  login(callback: (response: { authResponse?: { code?: string } | null }) => void, options: Record<string, unknown>): void;
}
declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

const SDK_SRC = "https://connect.facebook.net/en_US/sdk.js";
const fromFacebook = (origin: string) => {
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && (url.hostname === "facebook.com" || url.hostname.endsWith(".facebook.com"));
  } catch {
    return false;
  }
};

export function EmbeddedSignup({ config, onConnected }: { config: ConnectionState["embeddedSignup"]; onConnected: (s: ConnectionState) => void }) {
  const [ready, setReady] = useState(false);
  const [coexistence, setCoexistence] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The code and the ids arrive separately, in either order.
  const got = useRef<{ code: string; wabaId: string; phoneNumberId: string; coexistence: boolean; sent: boolean }>({ code: "", wabaId: "", phoneNumberId: "", coexistence: false, sent: false });

  const finish = useCallback(() => {
    const g = got.current;
    if (g.sent || !g.code || !g.wabaId) return;
    g.sent = true;
    setBusy(true);
    api<ConnectionState>("/whatsapp/connection/embedded", {
      method: "POST",
      body: { token: g.code, wabaId: g.wabaId, phoneNumberId: g.phoneNumberId || undefined, coexistence: g.coexistence },
    })
      .then(onConnected)
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, [onConnected]);

  useEffect(() => {
    const init = () => {
      window.FB?.init({ appId: config.appId, autoLogAppEvents: true, xfbml: false, version: config.graphVersion });
      setReady(true);
    };
    if (window.FB) {
      const t = setTimeout(init, 0);
      return () => clearTimeout(t);
    }
    window.fbAsyncInit = init;
    if (!document.querySelector(`script[src="${SDK_SRC}"]`)) {
      const script = document.createElement("script");
      script.src = SDK_SRC;
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.onerror = () => { setError("Facebook’s sign-up script could not be loaded. Turn off any blocker for this page and reload."); script.remove(); };
      document.body.appendChild(script);
    }
  }, [config.appId, config.graphVersion]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!fromFacebook(event.origin) || typeof event.data !== "string") return;
      let data: { type?: string; event?: string; data?: { waba_id?: string; phone_number_id?: string; error_message?: string; current_step?: string } };
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (data.event === "FINISH" || data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") {
        got.current.wabaId = data.data?.waba_id ?? "";
        got.current.phoneNumberId = data.data?.phone_number_id ?? "";
        got.current.coexistence = data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING";
        finish();
      } else if (data.event === "CANCEL") {
        setError(`Sign-up was closed before it finished${data.data?.current_step ? ` (at ${data.data.current_step})` : ""}.`);
      } else if (data.event === "ERROR") {
        setError(data.data?.error_message ? `Meta reported: ${data.data.error_message}` : "Meta reported an error during sign-up.");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [finish]);

  const launch = () => {
    setError("");
    got.current = { code: "", wabaId: "", phoneNumberId: "", coexistence, sent: false };
    // Must run straight from the click, or the browser blocks Meta's pop-up.
    window.FB?.login(
      (response) => {
        const code = response.authResponse?.code;
        if (!code) return;
        got.current.code = code;
        finish();
      },
      {
        config_id: config.configId,
        response_type: "code",
        override_default_response_type: true,
        extras: coexistence ? { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" } : { setup: {} },
      },
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <Banner text={error} />
      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" className="accent-pri w-4 h-4 mt-0.5" checked={coexistence} onChange={(e) => setCoexistence(e.target.checked)} />
        <span>My number is on the WhatsApp Business app and I want to keep using it there. <span className="text-mut">Meta decides whether this is offered for your number.</span></span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-pri" disabled={!ready || busy} onClick={launch}>
          <Icon name="chat" size={16} />{busy ? "Connecting…" : "Connect WhatsApp"}
        </button>
        {!ready && !error && <span className="text-[12.5px] text-mut">Loading Meta’s sign-up…</span>}
      </div>
    </div>
  );
}
