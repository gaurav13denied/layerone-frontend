"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";
import { Banner, Blank, Section, ShareBox, Skeleton, type Share } from "../shared";

interface ItemRow {
  itemId: string; item: string; variant: string;
  ordered: number; printed: number; ready: number; sent: number; delivered: number;
  status: string; orders: { id: string; ref: string; status: string }[];
}
interface ItemsStatus { scope: "open" | "all"; items: ItemRow[]; share: Share }

const TAG: Record<string, string> = {
  "Not started": "", Printing: "pill-pri", Printed: "pill-att", Sent: "pill-info", Delivered: "pill-ok",
};
const COLS = [
  ["ordered", "Ordered"], ["printed", "Printed"], ["ready", "Ready"], ["sent", "Sent"], ["delivered", "Delivered"],
] as const;

/** Every item the client has ordered, totalled across orders. */
export function ItemsSection({ clientId, version }: { clientId: string; version: number }) {
  const [scope, setScope] = useState<"open" | "all">("open");
  const [data, setData] = useState<ItemsStatus | null>(null);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let stale = false;
    api<ItemsStatus>(`/clients/${clientId}/items-status?scope=${scope}`)
      .then((d) => { if (!stale) { setData(d); setError(""); } })
      .catch((e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
    // `version`: a changed contact or WhatsApp opt-in changes who the share goes to
  }, [clientId, scope, version]);

  const shown = data?.scope === scope ? data : null;
  const total = (key: (typeof COLS)[number][0]) => shown?.items.reduce((s, r) => s + r[key], 0) ?? 0;

  return (
    <Section
      id="items" title="Items and status" count={shown?.items.length}
      actions={
        <>
          <div role="group" aria-label="Which orders" className="flex gap-0.5 p-0.5 rounded-lg bg-s2 border border-line">
            {([["open", "Open orders"], ["all", "All orders"]] as const).map(([key, label]) => (
              <button key={key} aria-pressed={scope === key} onClick={() => setScope(key)}
                className={`h-6 px-2.5 rounded-md text-[12.5px] font-medium ${scope === key ? "bg-s1 text-fg shadow-[var(--shadow)]" : "text-mut hover:text-fg"}`}>
                {label}
              </button>
            ))}
          </div>
          <button className="btn btn-sm btn-ghost" disabled={!shown?.items.length} onClick={() => setSharing(true)}>
            <Icon name="chat" size={15} />Share without prices
          </button>
        </>
      }
    >
      {error ? (
        <div className="p-4"><Banner text={error} /></div>
      ) : !shown ? (
        <Skeleton />
      ) : shown.items.length === 0 ? (
        <Blank icon="orders" title={scope === "open" ? "No open orders" : "No orders yet"}
          text={scope === "open" ? "Nothing is waiting for this client. Switch to All orders to see what they ordered before." : "Items appear here as soon as this client has an order."}
          action={<Link href="/app/orders" className="btn btn-sm btn-ghost"><Icon name="arrow" size={15} />Open Orders</Link>} />
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl min-w-[720px]">
            <thead>
              <tr>
                <th>Item</th>
                {COLS.map(([key, label]) => <th key={key} className="!text-right" title={key === "ready" ? "Printed and waiting to ship" : undefined}>{label}</th>)}
                <th>Status</th><th>Orders</th>
              </tr>
            </thead>
            <tbody>
              {shown.items.map((r) => (
                <tr key={`${r.itemId}|${r.variant}`}>
                  <td className="font-semibold">{r.item}{r.variant && <span className="text-mut font-normal"> · {r.variant}</span>}</td>
                  {COLS.map(([key]) => <td key={key} className={`text-right tabular-nums ${r[key] === 0 ? "text-dim" : ""}`}>{r[key].toLocaleString("en-IN")}</td>)}
                  <td><span className={`pill ${TAG[r.status] ?? ""}`}>{r.status}</span></td>
                  <td>
                    <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                      {r.orders.map((o) => <Link key={o.id} href={`/app/orders?order=${o.id}`} className="text-pri text-[12.5px] hover:underline whitespace-nowrap">{o.ref}</Link>)}
                    </div>
                  </td>
                </tr>
              ))}
              <tr>
                <td className="lbl">Total pieces</td>
                {COLS.map(([key]) => <td key={key} className="text-right tabular-nums font-semibold">{total(key).toLocaleString("en-IN")}</td>)}
                <td /><td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {sharing && shown && (
        <Modal title="Share item status" onClose={() => setSharing(false)}>
          <p className="text-[13px] text-mut -mt-3 mb-3">{scope === "open" ? "Open orders" : "All orders"} only. No prices, notes or follow-ups are included.</p>
          <ShareBox share={shown.share} />
        </Modal>
      )}
    </Section>
  );
}
