"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Dialog, Field, MessageBox, fmtDay, itemLabel, type ClientLite } from "../orders/shared";
import { SOURCE_LABEL, type IntakeResult, type Preview } from "./types";

function SourceTag({ source }: { source: string }) {
  return <span className={`pill ${source === "message" ? "pill-info" : ""}`}>{SOURCE_LABEL[source] ?? source}</span>;
}

/**
 * "Paste a WhatsApp message": the entry point that works without the WhatsApp
 * API. The pasted text goes through the same reader a webhook message would.
 */
export function PasteDialog({ tag, today, dueDays, clients, onClose, onDraft }: {
  tag: string; today: string; dueDays: number; clients: ClientLite[]; onClose: () => void; onDraft: (draftId: string, status?: string) => void;
}) {
  const [text, setText] = useState("");
  const [clientId, setClientId] = useState("");
  const [preview, setPreview] = useState<{ key: string; data: Preview } | null>(null);
  const [result, setResult] = useState<IntakeResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const body = text.trim();
  const key = `${clientId}|${body}`;

  // Live preview: read the message a moment after typing stops. Nothing is saved.
  useEffect(() => {
    if (!body) return;
    let live = true;
    const timer = setTimeout(() => {
      api<Preview>("/whatsapp/preview", { method: "POST", body: { text: body, clientId: clientId || undefined } })
        .then((data) => { if (live) { setPreview({ key: `${clientId}|${body}`, data }); setError(""); } })
        .catch((e) => { if (live) setError(e.message); });
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [body, clientId]);

  const shown = body && preview?.key === key ? preview.data : null;
  const reading = !!body && !shown && !error;
  const canSave = shown?.outcome === "preview" && !shown.already;
  const isStatus = shown?.outcome === "status";

  async function save() {
    setBusy(true);
    setError("");
    try {
      const res = await api<IntakeResult>("/whatsapp/intake", { method: "POST", body: { text: body, clientId: clientId || undefined } });
      if (res.outcome === "draft") onDraft(res.draftId);
      else setResult(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const example = `${tag} Orbit Toys\nref: PO-2311\ndue: 5 Nov\nDesk Dragon black - 40\nRing stand x 30`;

  return (
    <Dialog
      title="Paste a WhatsApp message" size="lg" onClose={onClose}
      sub={<>Copy the client&apos;s list from WhatsApp and paste it here. Line one must start with <span className="font-mono text-fg">{tag}</span>.</>}
      footer={<>
        <span className="text-[12.5px] text-mut mr-auto">Nothing becomes an order until you approve the draft.</span>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-pri" disabled={!canSave || busy} onClick={save}>
          <Icon name="inbox" size={16} />{busy ? "Creating…" : "Create draft"}
        </button>
      </>}
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-3.5 min-w-0">
          <Field label="Client" hint={`Leave on "Named in the message" when line one reads "${tag} Client name".`}>
            <select className="inp" value={clientId} onChange={(e) => { setClientId(e.target.value); setResult(null); }}>
              <option value="">Named in the message</option>
              {clients.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Message">
            <textarea
              className="inp !h-auto font-mono text-[13px] leading-relaxed py-2.5 min-h-[240px]" rows={11} autoFocus
              placeholder={example} value={text} onChange={(e) => { setText(e.target.value); setResult(null); }}
            />
          </Field>
          <p className="text-[12.5px] text-mut">
            One item per line: name, colour, quantity. Short forms such as blk, wht, pcs and &quot;20 pairs&quot; are read.
            Optional lines: <span className="font-mono">ref:</span>, <span className="font-mono">type:</span>, <span className="font-mono">due:</span>.
          </p>
        </div>

        <div className="min-w-0 flex flex-col gap-3">
          <div className="lbl">What the app reads</div>
          <Banner text={error} />
          {result && result.outcome !== "draft" && result.outcome !== "status" && (
            <div className="rounded-lg border border-att/40 bg-att/10 px-3.5 py-2.5 text-[13px] text-attfg flex flex-wrap items-center gap-2">
              <span className="flex-1 min-w-[200px]">{result.message}</span>
              {result.outcome === "already" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDraft(result.draftId, result.status)}>Open it</button>}
            </div>
          )}

          {!body && (
            <div className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-[13px] text-mut">
              Paste a message on the left. The parsed lines appear here as you type.
            </div>
          )}
          {reading && <div className="h-40 rounded-lg bg-s2 animate-pulse" />}

          {shown && shown.outcome !== "preview" && shown.outcome !== "status" && <Banner tone="att" text={shown.message} />}

          {isStatus && shown.outcome === "status" && (
            <>
              <p className="text-[13px] text-mut">{shown.message}</p>
              <MessageBox share={shown.share} />
            </>
          )}

          {shown?.outcome === "preview" && (
            <>
              {shown.already && (
                <div className="rounded-lg border border-att/40 bg-att/10 px-3.5 py-2.5 text-[13px] text-attfg flex flex-wrap items-center gap-2">
                  <span className="flex-1 min-w-[200px]">{shown.already.message}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDraft(shown.already!.draftId, shown.already!.status)}>Open it</button>
                </div>
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px] items-center">
                <dt className="text-mut">Client</dt>
                <dd className="flex flex-wrap items-center gap-2 min-w-0">
                  {shown.client
                    ? <><span className="font-medium truncate">{shown.client.name}</span><SourceTag source={shown.clientSource} /></>
                    : <span className="text-attfg">{shown.clientNameRaw ? `No client called "${shown.clientNameRaw}"` : "Not named: pick one"}</span>}
                </dd>
                {shown.command === "add" && shown.targetOrder && (<><dt className="text-mut">Adds to</dt><dd className="font-medium">Order {shown.targetOrder.ref}</dd></>)}
                {shown.command === "order" && (
                  <>
                    <dt className="text-mut">Reference</dt>
                    <dd className="flex flex-wrap items-center gap-2">{shown.ref ? <span className="font-medium">{shown.ref}</span> : <span className="text-dim">none</span>}{shown.ref && <SourceTag source={shown.refSource} />}</dd>
                    <dt className="text-mut">Type</dt>
                    <dd className="flex flex-wrap items-center gap-2"><span className="font-medium capitalize">{shown.type}</span><SourceTag source={shown.typeSource} /></dd>
                    <dt className="text-mut">Due</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <span className="font-medium tabular-nums">{fmtDay(shown.dueDate, today)}</span>
                      <SourceTag source={shown.dueSource} />
                      {shown.dueSource === "default" && <span className="text-[12px] text-mut">order date + {dueDays} days</span>}
                    </dd>
                  </>
                )}
              </dl>
              {shown.notes.map((n) => <Banner key={n} tone="att" text={n} />)}
              <div className="rounded-lg border border-line overflow-hidden">
                <table className="tbl">
                  <thead><tr><th>Line</th><th className="!text-right">Pieces</th></tr></thead>
                  <tbody>
                    {shown.lines.map((l, i) => (
                      <tr key={i}>
                        <td>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`font-medium ${l.itemId ? "" : "text-attfg"}`}>{l.itemId ? itemLabel(l.item, l.variant) : (l.name || "Not readable")}</span>
                            {!l.sure && <span className="pill pill-att">{l.reasonText || "Not sure"}</span>}
                          </div>
                          <div className="font-mono text-[11.5px] text-dim mt-0.5 whitespace-pre-wrap break-words">{l.raw}</div>
                        </td>
                        <td className="text-right tabular-nums align-top">
                          {l.qty > 0 ? l.pieces.toLocaleString("en-IN") : <span className="text-dim">–</span>}
                          {l.note && <div className="text-[11.5px] text-mut">{l.note}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {shown.lines.some((l) => !l.sure) && (
                <p className="text-[12.5px] text-mut">Lines marked in amber are decided on the draft: pick the item, add it to the catalog, or leave it out.</p>
              )}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
