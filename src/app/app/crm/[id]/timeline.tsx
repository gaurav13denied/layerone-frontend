"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Blank, Section, Skeleton, fmtStamp, rupees, type Access } from "../shared";

interface Entry {
  id: string; type: string; at: string; title: string; detail: string; amount: number | null; by: string; href: string | null;
}
interface Page { items: Entry[]; total: number; hasMore: boolean }

const ICON: Record<string, string> = {
  order: "orders", parcel: "truck", delivery: "check", bill: "bill", payment: "bill", message: "chat", note: "inbox", followup: "clock", document: "layers",
};
const PAGE_SIZE = 15;

/** What the feed holds for this viewer, said in words. */
function covers(can: Access) {
  const parts = [
    can.orders && "orders", can.parcels && "parcels", can.billing && "bills and payments", can.messages && "WhatsApp messages",
    "notes", "finished follow-ups", "documents",
  ].filter(Boolean) as string[];
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** One feed, newest first. The parent remounts it (by key) when something on the page changes. */
export function TimelineSection({ clientId, can }: { clientId: string; can: Access }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ total: 0, hasMore: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stale = false;
    api<Page>(`/clients/${clientId}/timeline?page=1&limit=${PAGE_SIZE}`)
      .then((p) => { if (!stale) { setEntries(p.items); setState(p); } })
      .catch((e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [clientId]);

  async function more() {
    setBusy(true);
    setError("");
    try {
      const next = await api<Page>(`/clients/${clientId}/timeline?page=${page + 1}&limit=${PAGE_SIZE}`);
      // something new may have pushed a row onto the next page: never show one twice
      setEntries((old) => [...(old ?? []), ...next.items.filter((n) => !old?.some((o) => o.id === n.id))]);
      setState(next);
      setPage(page + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section id="timeline" title="Activity" count={state.total} hint="Newest first">
      {error && <div className="p-4 pb-1"><Banner text={error} /></div>}
      {!entries ? (
        !error && <Skeleton className="h-40" />
      ) : entries.length === 0 ? (
        <Blank icon="clock" title="No activity yet" text={`This feed fills itself from ${covers(can)}.`} />
      ) : (
        <>
          <ol className="px-4 pt-3">
            {entries.map((e, i) => (
              <li key={e.id} className="flex gap-3">
                <div className="flex flex-col items-center flex-none">
                  <span className="chip !w-7 !h-7"><Icon name={ICON[e.type] ?? "layers"} size={14} /></span>
                  {i < entries.length - 1 && <span className="w-px flex-1 bg-line my-1" />}
                </div>
                <div className="min-w-0 flex-1 pb-3.5">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    {e.href
                      ? <Link href={e.href} className="font-medium text-[13.5px] hover:text-pri break-words">{e.title}</Link>
                      : <span className="font-medium text-[13.5px] break-words">{e.title}</span>}
                    {e.amount !== null && <span className="text-[13px] font-semibold tabular-nums">{rupees(e.amount)}</span>}
                  </div>
                  {e.detail && <div className="text-[12.5px] text-mut break-words">{e.detail}</div>}
                  <div className="text-[11.5px] text-dim mt-0.5">{fmtStamp(e.at)}{e.by && ` · ${e.by}`}</div>
                </div>
              </li>
            ))}
          </ol>
          {state.hasMore && (
            <div className="px-4 py-2.5 border-t border-line">
              <button className="btn btn-sm btn-ghost w-full" onClick={more} disabled={busy}>
                {busy ? "Loading…" : `Show older (${Math.max(0, state.total - entries.length)} more)`}
              </button>
            </div>
          )}
        </>
      )}
    </Section>
  );
}
