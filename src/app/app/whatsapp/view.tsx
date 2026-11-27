"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Banner, Empty, Kpi, KpiSkeleton, fmtDay, fmtStamp, pcs, type ClientLite, type ItemLite } from "../orders/shared";
import { ConnectionTab } from "./connection";
import { PasteDialog } from "./paste";
import { DraftReview } from "./review";
import { UnmatchedTab } from "./unmatched";
import { REJECT_LABEL, type Detail, type Overview, type Row } from "./types";

type Tab = "pending" | "approved" | "rejected";
const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "To review" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

type Section = "drafts" | "unmatched" | "connection";
const SECTIONS: { key: Section; label: string }[] = [
  { key: "drafts", label: "Drafts" },
  { key: "unmatched", label: "Unmatched" },
  { key: "connection", label: "Connection" },
];
/** A link such as ?tab=unmatched or ?draft=<id> (from a notification) opens the right place. */
function fromAddress(q: { get(name: string): string | null }): { section: Section; draft: string | null } {
  const tab = q.get("tab");
  return { section: tab === "unmatched" || tab === "connection" ? tab : "drafts", draft: q.get("draft") };
}

function DraftCard({ row, active, today, onOpen }: { row: Row; active: boolean; today: string; onOpen: () => void }) {
  const name = row.client || (row.clientNameRaw ? `“${row.clientNameRaw}”` : "Client not known");
  return (
    <button
      type="button" onClick={onOpen} aria-current={active}
      className={`w-full text-left px-4 py-3 border-b border-line last:border-b-0 transition-colors ${active ? "bg-pri/[0.07] shadow-[inset_3px_0_0_var(--pri)]" : "hover:bg-s2"}`}
    >
      <div className="flex items-center gap-2">
        <span className={`font-semibold text-[13.5px] truncate flex-1 ${row.client ? "" : "text-attfg"}`}>{name}</span>
        <span className="text-[11.5px] text-dim tabular-nums whitespace-nowrap">{fmtStamp(row.receivedAt)}</span>
      </div>
      <div className="text-[12.5px] text-mut mt-0.5 truncate">{row.excerpt}</div>
      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        <span className="pill tabular-nums">{row.lineCount} {row.lineCount === 1 ? "line" : "lines"} · {pcs(row.pieces)}</span>
        {row.status === "pending" && row.needDecision > 0 && <span className="pill pill-att tabular-nums">{row.needDecision} to decide</span>}
        {row.status === "pending" && row.needDecision === 0 && row.clientId && <span className="pill pill-ok">Ready</span>}
        {row.status === "pending" && row.duplicates > 0 && <span className="pill pill-urg">Possible duplicate</span>}
        {row.command === "add" && <span className="pill pill-pri">Adds to {row.targetOrder?.ref}</span>}
        {row.status === "approved" && row.order && <span className="pill pill-ok">Order {row.order.ref}</span>}
        {row.status === "approved" && row.autoApproved && <span className="pill pill-info">Auto-approved</span>}
        {row.status === "rejected" && <span className="pill pill-urg">{REJECT_LABEL[row.rejectReason] ?? row.rejectReason}</span>}
        {row.status === "pending" && <span className="text-[11.5px] text-dim ml-auto tabular-nums">due {fmtDay(row.dueDate, today)}</span>}
      </div>
    </button>
  );
}

export default function WhatsappView() {
  // useSearchParams needs a Suspense boundary
  return <Suspense fallback={null}><WhatsappScreen /></Suspense>;
}

function WhatsappScreen() {
  const { session } = useSession();
  const role = session.user.role;
  const enabled = session.tenant!.modules.includes("whatsapp");
  // Spec "Who can do what": WhatsApp drafts are for the owner and managers; nobody else sees them.
  const allowed = role === "tenant_admin" || role === "manager";
  const on = enabled && allowed;

  const [overview, setOverview] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [rows, setRows] = useState<{ tab: Tab; list: Row[] } | null>(null);
  const [clients, setClients] = useState<ClientLite[] | null>(null);
  const [items, setItems] = useState<ItemLite[] | null>(null);
  // The router's own view of the address: during a client-side navigation
  // window.location still shows the page being left when this first renders.
  const params = useSearchParams();
  const address = params.toString();
  const [start] = useState(() => fromAddress(params));
  const [section, setSection] = useState<Section>(start.section);
  const [selected, setSelected] = useState<string | null>(start.draft);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [pasting, setPasting] = useState(false);
  // A notification tapped while this page is already open changes only the query.
  const [seenAddress, setSeenAddress] = useState(address);
  if (address !== seenAddress) {
    setSeenAddress(address);
    if (address) {
      const next = fromAddress(params);
      setSection(next.section);
      if (next.draft) {
        setTab("pending");
        setSelected(next.draft);
        setQ("");
      }
    }
  }

  const load = useCallback(() => {
    api<Overview>("/whatsapp/overview").then((o) => { setOverview(o); setError(""); }).catch((e) => setError(e.message));
    api<Row[]>(`/whatsapp/drafts?status=${tab}`).then((list) => setRows({ tab, list })).catch((e) => setError(e.message));
  }, [tab]);
  const loadCatalog = useCallback(() => {
    api<ClientLite[]>("/clients").then(setClients).catch((e) => setError(e.message));
    api<ItemLite[]>("/items").then(setItems).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!on) return;
    loadCatalog();
  }, [on, loadCatalog]);
  useEffect(() => {
    if (!on) return;
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [on, load]);

  const list = rows?.tab === tab ? rows.list : null;
  const needle = q.trim().toLowerCase();
  const shown = list?.filter((r) => !needle || [r.client, r.clientNameRaw, r.ref, r.excerpt, r.order?.ref ?? ""].some((v) => v.toLowerCase().includes(needle)));
  // The open draft: the one clicked, or the first in the list.
  const activeId = selected && list?.some((r) => r.id === selected) ? selected : (shown?.[0]?.id ?? null);

  useEffect(() => {
    if (!on || !activeId) return;
    let live = true;
    api<Detail>(`/whatsapp/drafts/${activeId}`).then((d) => { if (live) setDetail(d); }).catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [on, activeId]);

  if (!enabled) {
    return (<><PageHeader title="WhatsApp drafts" /><p className="p-8 text-mut">WhatsApp drafts is switched off for your farm. Contact LayerOne support to add it.</p></>);
  }
  if (!allowed) {
    return (
      <>
        <PageHeader title="WhatsApp drafts" />
        <main className="p-4 sm:p-6 w-full">
          <Empty icon="shield" title="No access to WhatsApp drafts" text="Draft orders are reviewed by the owner and managers. Approved drafts show up under Orders like any other order." action={<Link href="/app/orders" className="btn btn-pri"><Icon name="arrow" size={16} />Open Orders</Link>} />
        </main>
      </>
    );
  }

  const switchTab = (t: Tab) => { setTab(t); setSelected(null); setQ(""); };
  /** The query is dropped once the person moves on, so the same link works again. */
  const pickSection = (s: Section) => {
    setSection(s);
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  };
  /** From the Unmatched inbox: show the draft in whichever list it is in now. */
  const openDraft = (id: string) => {
    api<Detail>(`/whatsapp/drafts/${id}`)
      .then((d) => { setDetail(d); setTab(d.status); setSelected(d.id); setQ(""); setSection("drafts"); })
      .catch((e) => setError(e.message));
  };
  const current = detail && detail.id === activeId ? detail : null;
  const ready = !!(overview && list && clients && items);
  const activeClients = clients?.filter((c) => c.active) ?? [];
  const k = overview?.kpis;

  return (
    <>
      <PageHeader title="WhatsApp drafts" sub={overview ? `Tag ${overview.tag} · ${overview.kpis.pending} to review` : undefined}>
        {ready && activeClients.length > 0 && (
          <button className="btn btn-pri btn-sm" onClick={() => setPasting(true)}><Icon name="plus" size={15} />Paste a WhatsApp message</button>
        )}
      </PageHeader>

      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        <Banner text={error} />

        {!k ? (!error && <KpiSkeleton />) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi icon="inbox" label="Drafts to review" value={k.pending} tone={k.pending ? "att" : "ok"} />
            <Kpi icon="clock" label="Lines needing a decision" value={k.linesNeedingDecision} tone={k.linesNeedingDecision ? "att" : "ok"} />
            <Kpi icon="check" label="Approved this week" value={k.approvedThisWeek} tone="pri" />
            <Kpi icon="chat" label="Unmatched messages" value={overview!.unmatched} tone={overview!.unmatched ? "att" : "ok"} />
          </div>
        )}

        {ready && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line">
            <div role="tablist" aria-label="WhatsApp sections" className="flex gap-1">
              {SECTIONS.map((s) => (
                <button
                  key={s.key} role="tab" aria-selected={section === s.key} onClick={() => pickSection(s.key)}
                  className={`h-9 px-3 text-[13.5px] font-medium border-b-2 -mb-px transition-colors ${section === s.key ? "border-pri text-fg" : "border-transparent text-mut hover:text-fg"}`}
                >
                  {s.label}
                  {s.key === "unmatched" && overview!.unmatched > 0 && <span className="pill pill-att ml-1.5 tabular-nums">{overview!.unmatched}</span>}
                </button>
              ))}
            </div>
            <span className="ml-auto pb-1.5 flex items-center gap-2 text-[12.5px] text-mut">
              {overview!.connection.connected
                ? <><span className="pill pill-ok">Connected</span><span className="tabular-nums hidden sm:inline">{overview!.connection.receivingNumber}</span></>
                : <><span className="pill">Paste mode</span><span className="hidden sm:inline">your own number is not connected</span></>}
            </span>
          </div>
        )}

        {!ready && !error && <div className="card h-80 animate-pulse !bg-s2" />}

        {ready && section === "unmatched" && <UnmatchedTab clients={clients!} tag={overview!.tag} onChanged={load} onOpenDraft={openDraft} />}
        {ready && section === "connection" && <ConnectionTab tag={overview!.tag} owner={role === "tenant_admin"} onChanged={load} />}

        {ready && section === "drafts" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div role="tablist" className="inline-flex rounded-lg border border-line bg-s1 p-0.5">
                {TABS.map((t) => (
                  <button
                    key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => switchTab(t.key)}
                    className={`h-8 px-3 rounded-md text-[13px] font-medium transition-colors ${tab === t.key ? "bg-pri text-priink" : "text-mut hover:text-fg"}`}
                  >
                    {t.label}
                    {t.key === "pending" && k!.pending > 0 && <span className="ml-1.5 tabular-nums opacity-80">{k!.pending}</span>}
                  </button>
                ))}
              </div>
              <input type="search" className="inp sm:!w-72 sm:ml-auto" placeholder="Search client, reference or text" aria-label="Search drafts" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>

            {list!.length === 0 ? (
              tab === "pending" ? (
                <Empty
                  icon="chat" title="No drafts to review"
                  text={activeClients.length === 0
                    ? <>Drafts point at a client and at items from your catalog. Add them under Clients &amp; CRM first.</>
                    : <>Copy a client&apos;s order list from WhatsApp and paste it here. Put <span className="font-mono text-fg">{overview!.tag}</span> on line one, then one item per line. The app reads it into a draft for you to approve.</>}
                  action={activeClients.length === 0
                    ? <Link href="/app/crm" className="btn btn-pri"><Icon name="arrow" size={16} />Open Clients &amp; CRM</Link>
                    : <button className="btn btn-pri" onClick={() => setPasting(true)}><Icon name="plus" size={16} />Paste a WhatsApp message</button>}
                />
              ) : (
                <div className="card px-6 py-10 text-center text-[13.5px] text-mut">{tab === "approved" ? "No draft has been approved yet." : "No draft has been rejected."}</div>
              )
            ) : (
              <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] items-start">
                <div className="card overflow-hidden lg:sticky lg:top-[68px] lg:max-h-[calc(100vh-84px)] lg:overflow-y-auto">
                  {shown!.length === 0 && <div className="px-4 py-8 text-center text-[13px] text-mut">Nothing matches the search.</div>}
                  {shown!.map((r) => <DraftCard key={r.id} row={r} active={r.id === activeId} today={overview!.today} onOpen={() => setSelected(r.id)} />)}
                </div>
                {current ? (
                  <DraftReview
                    key={current.id} d={current} clients={clients!} items={items!} today={overview!.today} rejectReasons={overview!.rejectReasons}
                    onChange={(d) => { setDetail(d); load(); loadCatalog(); }}
                    onDone={(d) => { setDetail(d); setTab(d.status === "approved" ? "approved" : "rejected"); setSelected(d.id); setQ(""); loadCatalog(); }}
                  />
                ) : activeId ? <div className="card h-96 animate-pulse !bg-s2" /> : <div className="card px-6 py-10 text-center text-[13.5px] text-mut">Pick a draft on the left.</div>}
              </div>
            )}
          </>
        )}
      </main>

      {pasting && overview && clients && (
        <PasteDialog
          tag={overview.tag} today={overview.today} dueDays={overview.dueDateDefaultDays} clients={clients} onClose={() => setPasting(false)}
          onDraft={(id, status) => { setPasting(false); setTab(status === "approved" || status === "rejected" ? status : "pending"); setSelected(id); setQ(""); load(); }}
        />
      )}
    </>
  );
}
