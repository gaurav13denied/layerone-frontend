"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api, type ApiError } from "@/lib/api";
import { Banner, rupees, type ClientDetail, type Overview } from "../shared";
import { DocumentsSection } from "./documents";
import { FollowUpsSection } from "./followups";
import { ItemsSection } from "./items";
import { NotesSection } from "./notes";
import { ProfileSection } from "./profile";
import { TimelineSection } from "./timeline";

function Glance({ icon, label, value, hint, tone = "pri" }: {
  icon: string; label: string; value: ReactNode; hint: ReactNode; tone?: "pri" | "att" | "urg" | "ok";
}) {
  const chip = { pri: "bg-pri/10 text-pri", ok: "bg-ok/12 text-okfg", att: "bg-att/15 text-attfg", urg: "bg-urg/12 text-urgfg" }[tone];
  return (
    <div className="card p-4 flex items-center gap-3.5 min-w-0">
      <span className={`grid place-items-center w-9 h-9 rounded-lg flex-none ${chip}`}><Icon name={icon} size={18} /></span>
      <div className="min-w-0">
        <div className="text-[22px] font-semibold leading-none tracking-tight tabular-nums">{value}</div>
        <div className="text-[12.5px] text-mut mt-1.5 truncate">{label}<span className="text-dim"> · {hint}</span></div>
      </div>
    </div>
  );
}

/** Only the numbers this viewer is allowed to see; each one is worked out by the server from records. */
function AtAGlance({ o }: { o: Overview }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {o.orders && (
        <>
          <Glance icon="orders" label="Open orders" value={o.orders.openOrders} hint={o.orders.openOrders ? "not closed yet" : "none waiting"} />
          <Glance icon="truck" label="Pieces left to send" value={o.orders.piecesLeftToSend.toLocaleString("en-IN")} hint="on open orders" tone={o.orders.piecesLeftToSend ? "att" : "ok"} />
        </>
      )}
      {o.billing && (
        <>
          <Glance icon="bill" label="Owed" value={rupees(o.billing.owed)}
            hint={o.billing.overdue > 0 ? `${rupees(o.billing.overdue)} overdue` : o.billing.owed > 0 ? "none overdue" : "nothing due"}
            tone={o.billing.overdue > 0 ? "urg" : o.billing.owed > 0 ? "att" : "ok"} />
          <Glance icon="clock" label="Avg days to pay" value={o.billing.avgDaysToPay ?? "–"}
            hint={o.billing.billsPaid ? `${o.billing.billsPaid} paid ${o.billing.billsPaid === 1 ? "bill" : "bills"}` : "no paid bills yet"} />
        </>
      )}
      <Glance icon="check" label="Open follow-ups" value={o.followUps.open} hint={o.followUps.due ? `${o.followUps.due} due` : "none due"} tone={o.followUps.due ? "att" : "pri"} />
    </div>
  );
}

export default function ClientPageView({ id }: { id: string }) {
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  /** Bumped after any change so the numbers and the feed are read again. */
  const [version, setVersion] = useState(0);
  const clientId = encodeURIComponent(id);

  const load = useCallback(() => {
    Promise.all([api<ClientDetail>(`/clients/${clientId}`), api<Overview>(`/clients/${clientId}/overview`)])
      .then(([c, o]) => { setClient(c); setOverview(o); setError(""); })
      .catch((e: ApiError) => { if (e.status === 404) setMissing(true); else setError(e.message); });
  }, [clientId]);
  useEffect(() => { load(); }, [load, version]);
  const changed = () => setVersion((v) => v + 1);

  const back = (
    <Link href="/app/crm" className="btn btn-sm btn-ghost">
      <Icon name="chev" size={14} className="rotate-180" /><span className="hidden sm:inline">All clients</span><span className="sm:hidden">Back</span>
    </Link>
  );

  if (missing) {
    return (
      <>
        <PageHeader title="Client not found">{back}</PageHeader>
        <main className="p-4 sm:p-6">
          <div className="card px-6 py-12 text-center flex flex-col items-center gap-2.5">
            <span className="grid place-items-center w-12 h-12 rounded-xl bg-pri/10 text-pri"><Icon name="users" size={24} /></span>
            <h2 className="font-semibold text-[16px]">This client does not exist</h2>
            <p className="text-mut text-[13.5px] max-w-md">The link may be old, or the client belongs to another farm.</p>
            <Link href="/app/crm" className="btn btn-pri mt-2">Go to Clients</Link>
          </div>
        </main>
      </>
    );
  }

  const can = overview?.can;
  return (
    <>
      <PageHeader title={client?.name ?? "Client"} sub={client ? [client.legalName, client.state, ...client.tags].filter(Boolean).join(" · ") : undefined}>
        {client && !client.active && <span className="pill">Archived</span>}
        {back}
      </PageHeader>
      <main className="p-4 sm:p-6 w-full flex flex-col gap-4">
        {error && (
          <div className="flex flex-wrap items-center gap-2">
            <Banner text={error} />
            <button className="btn btn-sm btn-ghost" onClick={load}>Try again</button>
          </div>
        )}
        {!client || !overview || !can ? (
          !error && (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-[70px] animate-pulse !bg-s2" />)}</div>
              <div className="card h-72 animate-pulse !bg-s2" />
            </>
          )
        ) : (
          <>
            <AtAGlance o={overview} />
            {can.orders && <ItemsSection clientId={clientId} version={version} />}
            <div className="grid gap-4 items-start lg:grid-cols-2 2xl:grid-cols-3">
              <div className="flex flex-col gap-4 min-w-0">
                <FollowUpsSection clientId={clientId} canEdit={can.edit} today={overview.today} onChanged={changed} />
                <NotesSection clientId={clientId} canEdit={can.edit} onChanged={changed} />
              </div>
              <div className="flex flex-col gap-4 min-w-0 2xl:order-first">
                <TimelineSection key={version} clientId={clientId} can={can} />
              </div>
              <div className="flex flex-col gap-4 min-w-0 lg:col-span-2 2xl:col-span-1">
                <DocumentsSection clientId={clientId} canEdit={can.edit} showBilling={can.billing} today={overview.today} onChanged={changed} />
                <ProfileSection client={client} canEdit={can.edit} onChanged={changed} />
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
