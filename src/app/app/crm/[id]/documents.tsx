"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api, apiFetch, downloadFile } from "@/lib/api";
import { Banner, Blank, ErrorBox, IconButton, Section, ShareBox, Skeleton, fileSize, fmtDay, fmtStamp, rupees, type Share } from "../shared";

interface Doc { id: string; name: string; mimeType: string; size: number; createdAt: string; uploadedBy: string }
interface BillRow { id: string; number: string; date: string; total: number; status: string; paidStatus: string; overdue: boolean }
interface Statement { from: string; to: string; closing: number; message: Share }

const MAX_BYTES = 5 * 1024 * 1024;
const BILLS_SHOWN = 4;

function billPill(b: BillRow) {
  if (b.status === "draft") return <span className="pill pill-att">Draft</span>;
  if (b.status === "cancelled") return <span className="pill">Cancelled</span>;
  if (b.paidStatus === "paid") return <span className="pill pill-ok">Paid</span>;
  if (b.overdue) return <span className="pill pill-urg">Overdue</span>;
  return <span className="pill">{b.paidStatus === "part_paid" ? "Part paid" : "Unpaid"}</span>;
}

/** The client's bills and statement, for viewers with billing access. */
function BillsAndStatement({ clientId, today }: { clientId: string; today: string }) {
  const [bills, setBills] = useState<BillRow[] | null>(null);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    api<BillRow[]>(`/bills?clientId=${clientId}`)
      .then((b) => { if (!stale) setBills(b); })
      .catch((e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [clientId]);

  async function send() {
    setBusy(true);
    setError("");
    try {
      setStatement(await api<Statement>(`/clients/${clientId}/statement`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** The print page needs the session, so it is fetched and then shown in a new tab. */
  async function print() {
    // opened inside the click, so the browser does not treat it as a pop-up
    const tab = window.open("", "_blank");
    setError("");
    try {
      const html = await (await apiFetch(`/clients/${clientId}/statement/print`)).text();
      const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
      if (tab) tab.location.replace(url);
      else window.location.assign(url);
    } catch (e) {
      tab?.close();
      setError((e as Error).message);
    }
  }

  return (
    <div className="border-t border-line px-4 py-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <h3 className="lbl flex-1">Bills and statement</h3>
        <button className="btn btn-sm btn-ghost" onClick={print}><Icon name="bill" size={14} />Print statement</button>
        <button className="btn btn-sm btn-ghost" onClick={send} disabled={busy}><Icon name="chat" size={14} />{busy ? "Preparing…" : "Send statement"}</button>
      </div>
      <ErrorBox text={error} />
      {bills && bills.length === 0 && <p className="text-[13px] text-mut mt-1.5">No bills yet. A bill is made when a parcel is delivered.</p>}
      {bills && bills.length > 0 && (
        <>
          <ul className="divide-y divide-line mt-1">
            {bills.slice(0, BILLS_SHOWN).map((b) => (
              <li key={b.id} className="py-1.5 flex items-center gap-2 text-[13px]">
                <Link href={`/app/billing?bill=${b.id}`} className="font-mono text-[12.5px] text-pri hover:underline truncate">{b.number}</Link>
                <span className="text-mut text-[12px] whitespace-nowrap">{fmtDay(b.date, today)}</span>
                <span className="ml-auto tabular-nums font-medium">{rupees(b.total)}</span>
                {billPill(b)}
              </li>
            ))}
          </ul>
          <Link href="/app/billing" className="inline-block mt-1.5 text-[12.5px] text-pri hover:underline">
            {bills.length > BILLS_SHOWN ? `See all ${bills.length} bills in Billing` : "Open Billing"}
          </Link>
        </>
      )}
      {statement && (
        <Modal title="Send the statement" onClose={() => setStatement(null)}>
          <p className="text-[13px] text-mut -mt-3 mb-3">
            {fmtDay(statement.from, today)} to {fmtDay(statement.to, today)}. Print it and save as PDF to attach it in WhatsApp.
          </p>
          <ShareBox share={statement.message} />
        </Modal>
      )}
    </div>
  );
}

export function DocumentsSection({ clientId, canEdit, showBilling, today, onChanged }: {
  clientId: string; canEdit: boolean; showBilling: boolean; today: string; onChanged: () => void;
}) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/clients/${clientId}/documents`;

  const load = useCallback(() => {
    api<Doc[]>(base).then(setDocs).catch((e) => setError(e.message));
  }, [base]);
  useEffect(() => { load(); }, [load]);

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > MAX_BYTES) { setError("Files can be at most 5 MB"); return; }
    const body = new FormData();
    body.append("file", file);
    setBusy(true);
    setError("");
    try {
      await apiFetch(base, { method: "POST", body });
      load();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const download = (d: Doc) => {
    setError("");
    downloadFile(`${base}/${d.id}`, d.name).catch((e) => setError(e.message));
  };
  const remove = (d: Doc) => {
    if (!confirm(`Delete "${d.name}"? This cannot be undone.`)) return;
    setError("");
    api(`${base}/${d.id}`, { method: "DELETE" }).then(() => { load(); onChanged(); }).catch((e) => setError(e.message));
  };

  const picker = canEdit && (
    <label className={`btn btn-sm btn-ghost cursor-pointer focus-within:outline-2 focus-within:outline-pri ${busy ? "opacity-50 pointer-events-none" : ""}`}>
      <Icon name="plus" size={14} />{busy ? "Uploading…" : "Upload"}
      <input type="file" className="sr-only" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp" onChange={upload} disabled={busy} />
    </label>
  );

  return (
    <Section id="documents" title="Documents" count={docs?.length} actions={picker}>
      {error && <div className="p-4 pb-1"><Banner text={error} /></div>}
      {!docs ? (
        !error && <Skeleton className="h-16" />
      ) : docs.length === 0 ? (
        <Blank icon="layers" title="No documents yet"
          text={canEdit ? "Keep purchase orders and agreements here: PDF, PNG, JPG or WEBP, up to 5 MB each." : "The owner or a manager can add purchase orders and other files."} />
      ) : (
        <ul className="divide-y divide-line">
          {docs.map((d) => (
            <li key={d.id} className="px-4 py-2 flex items-center gap-2.5">
              <span className="pill !h-5 !text-[10.5px] !px-1.5">{d.mimeType === "application/pdf" ? "PDF" : "IMG"}</span>
              <div className="min-w-0 flex-1">
                <button type="button" className="block max-w-full truncate text-left text-[13.5px] font-medium hover:text-pri" onClick={() => download(d)} title={`Download ${d.name}`}>{d.name}</button>
                <div className="text-[11.5px] text-mut truncate">{fileSize(d.size)} · {fmtStamp(d.createdAt)}{d.uploadedBy && ` · ${d.uploadedBy}`}</div>
              </div>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => download(d)}>Download</button>
              {canEdit && <IconButton label={`Delete ${d.name}`} icon="x" danger onClick={() => remove(d)} />}
            </li>
          ))}
        </ul>
      )}
      {showBilling && <BillsAndStatement clientId={clientId} today={today} />}
    </Section>
  );
}
