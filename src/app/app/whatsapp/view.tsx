"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Banner, Empty, Kpi, KpiSkeleton, fmtDay, fmtStamp, pcs, type ClientLite, type ItemLite } from "../orders/shared";
import { PasteDialog } from "./paste";
import { DraftReview } from "./review";
import { REJECT_LABEL, type Detail, type Overview, type Row } from "./types";

type Tab = "pending" | "approved" | "rejected";
const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "To review" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

/** What a farm will need when its own number can be connected (PROJECT_OVERVIEW section 5). */
const NEEDS = [
  { title: "A phone number", text: "One that can receive an SMS or a call, and is not on normal WhatsApp. A number on the WhatsApp Business app may be kept; that depends on what Meta offers for Indian numbers at the time." },
  { title: "A Facebook login and your business name", text: "You sign in to Meta inside LayerOne, pick or create your business, and choose a display name that Meta approves." },
  { title: "A payment method with Meta", text: "Added to your own WhatsApp Business Account. Meta bills you directly for template messages; LayerOne adds nothing on top." },
];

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
        {row.status === "rejected" && <span className="pill pill-urg">{REJECT_LABEL[row.rejectReason] ?? row.rejectReason}</span>}
        {row.status === "pending" && <span className="text-[11.5px] text-dim ml-auto tabular-nums">due {fmtDay(row.dueDate, today)}</span>}
      </div>
    </button>
  );
}

export default function WhatsappView() {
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
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [pasting, setPasting] = useState(false);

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
            <Kpi icon="chat" label="API not connected" value={<span className="text-[17px]">Paste mode</span>} tone="pri" />
          </div>
        )}

        {!ready && !error && <div className="card h-80 animate-pulse !bg-s2" />}

        {ready && (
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

            {/* honest status of the API connection */}
            <section className="card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="grid place-items-center w-9 h-9 rounded-lg bg-pri/10 text-pri flex-none"><Icon name="chat" size={18} /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-[14.5px]">How to connect your WhatsApp number</h2>
                  <p className="text-[12.5px] text-mut">So tagged messages arrive here by themselves and replies go out from your own number.</p>
                </div>
                <span className="pill pill-att">Not available yet</span>
              </div>
              <p className="text-[13px] text-mut mt-3 max-w-3xl">
                Connecting a number needs Meta&apos;s approval of LayerOne as a WhatsApp provider, which we do not have yet. Until then nothing is sent or received
                automatically: you paste the client&apos;s message here, and the app prepares each reply for you to send from your own WhatsApp with one tap.
                When connecting opens, you will need:
              </p>
              <ol className="grid gap-3 md:grid-cols-3 mt-3">
                {NEEDS.map((n, i) => (
                  <li key={n.title} className="rounded-lg border border-line p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="grid place-items-center w-5 h-5 rounded-full bg-s3 text-[11.5px] font-semibold tabular-nums">{i + 1}</span>
                      <span className="font-medium text-[13.5px]">{n.title}</span>
                    </div>
                    <p className="text-[12.5px] text-mut mt-1.5">{n.text}</p>
                  </li>
                ))}
              </ol>
              <p className="text-[12px] text-dim mt-3">WhatsApp groups cannot be read by any app. A list from a group is forwarded, or pasted here, with {overview!.tag} and the client&apos;s name on line one.</p>
            </section>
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
