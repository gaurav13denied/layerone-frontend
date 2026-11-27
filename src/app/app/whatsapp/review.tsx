"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Dialog, Field, ItemPicker, fmtDay, fmtStamp, pcs, type ClientLite, type ItemLite } from "../orders/shared";
import { REJECT_LABEL, ROUTE_LABEL, SOURCE_LABEL, type Confirmation, type Detail, type DraftLine, type DraftPatch, type LinePatch } from "./types";

function SourceTag({ source }: { source: string }) {
  if (!source) return null;
  const tone = source === "message" || source === "chat" ? "pill-info" : source === "edited" || source === "picked" ? "pill-pri" : "";
  return <span className={`pill ${tone}`}>{SOURCE_LABEL[source] ?? source}</span>;
}

function HeaderField({ label, source, children }: { label: string; source?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="lbl">{label}</div>
      <div className="mt-1 text-[14px] font-medium truncate">{children}</div>
      {source && <div className="mt-1.5"><SourceTag source={source} /></div>}
    </div>
  );
}

/** The client's message as it looked in the chat. */
function Bubble({ body, mine, caption }: { body: string; mine?: boolean; caption: string }) {
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[92%] sm:max-w-[80%] rounded-2xl px-3.5 py-2.5 border ${mine ? "rounded-tr-sm bg-ok/10 border-ok/25" : "rounded-tl-sm bg-s2 border-line"}`}>
        <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed">{body}</pre>
        <div className="mt-1 text-[11px] text-dim text-right">{caption}</div>
      </div>
    </div>
  );
}

/* ---------- prepared confirmation ---------- */

const SENT_STATE: Record<Confirmation["status"], { label: string; pill: string }> = {
  prepared: { label: "Prepared, not sent", pill: "pill-att" },
  marked_sent: { label: "Marked as sent", pill: "pill-ok" },
  queued: { label: "Accepted by WhatsApp, waiting", pill: "pill-info" },
  sent: { label: "Sent", pill: "pill-ok" },
  delivered: { label: "Delivered", pill: "pill-ok" },
  read: { label: "Read", pill: "pill-ok" },
  failed: { label: "Not sent: failed", pill: "pill-urg" },
};

function ConfirmationCard({ c, order, onChange, onRefresh }: {
  c: Confirmation; order: { id: string; ref: string } | null; onChange: (c: Confirmation) => void; onRefresh: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(c.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  const act = async (action: "mark-sent" | "send") => {
    setBusy(true);
    setError("");
    try {
      onChange(await api<Confirmation>(`/whatsapp/messages/${c.messageId}/${action}`, { method: "POST" }));
    } catch (e) {
      setError((e as Error).message);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };
  const byHand = c.status === "marked_sent";
  const sendable = c.status === "prepared" || c.status === "failed";
  const state = SENT_STATE[c.status] ?? SENT_STATE.prepared;
  const when = c.status === "read" ? c.readAt : c.status === "delivered" ? c.deliveredAt : c.status === "sent" || byHand ? c.sentAt : null;
  return (
    <section className="rounded-[10px] border border-line p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-[14px] flex-1">Order confirmed message</h3>
        <span className={`pill ${state.pill}`}>{state.label}{when ? ` · ${fmtStamp(when)}` : ""}</span>
      </div>
      <Banner text={error || (c.status === "failed" ? c.error : "")} />
      <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed rounded-lg border border-line bg-s2/60 px-3.5 py-3">{c.text}</pre>
      <p className="text-[12.5px] text-mut">
        {c.waLink
          ? <>Goes to <span className="text-fg font-medium">{c.contactName}</span> (+{c.phone}).{sendable && " Open WhatsApp fills in the text; you tap Send there."}</>
          : <span className="text-attfg">{c.reason}</span>}
      </p>
      {sendable && c.waLink && (
        <p className="text-[12.5px] text-mut">
          {!c.api.available
            ? <>Send via API is not available: {c.api.reason}</>
            : c.api.mode === "template"
              ? "Send via API will use your approved WhatsApp template, because this person has not written in the last 24 hours. Meta may charge your WhatsApp account for it."
              : "Send via API sends this text from your connected number: this person wrote within the last 24 hours."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {sendable && c.api.available && (
          <button type="button" className="btn btn-pri btn-sm" disabled={busy} onClick={() => act("send")}>
            <Icon name="arrow" size={15} />{busy ? "Working…" : c.status === "failed" ? "Send again via API" : "Send via API"}
          </button>
        )}
        {sendable && c.waLink && <a href={c.waLink} target="_blank" rel="noopener noreferrer" className={`btn btn-sm ${c.api.available ? "btn-ghost" : "btn-pri"}`}><Icon name="chat" size={15} />Open WhatsApp</a>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}><Icon name={copied ? "check" : "orders"} size={15} />{copied ? "Copied" : "Copy text"}</button>
        {sendable && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act("mark-sent")}><Icon name="check" size={15} />Mark as sent</button>}
        {!sendable && !byHand && <button type="button" className="btn btn-ghost btn-sm" onClick={onRefresh}>Refresh status</button>}
        {order && <Link href="/app/orders" className="btn btn-ghost btn-sm sm:ml-auto"><Icon name="arrow" size={15} />Order {order.ref} in Orders</Link>}
      </div>
      {byHand && c.sentBy && <p className="text-[12px] text-dim">Marked by {c.sentBy}. The app does not know whether WhatsApp delivered it.</p>}
      {!sendable && !byHand && c.sentBy && <p className="text-[12px] text-dim">Sent via API by {c.sentBy}{c.apiKind === "template" ? " as a template" : ""}. Sent, delivered and read come from WhatsApp.</p>}
    </section>
  );
}

/* ---------- one parsed line ---------- */

function LineRow({ line, items, readOnly, busy, patch }: {
  line: DraftLine; items: ItemLite[]; readOnly: boolean; busy: boolean; patch: (p: LinePatch) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [qtyText, setQtyText] = useState<string | null>(null);
  const [newName, setNewName] = useState(line.newItemName || line.name);
  const [newVariants, setNewVariants] = useState(line.newItemVariants.join(", "));

  const leftOut = line.action === "leave_out";
  const isNew = line.action === "new_item";
  const unknown = line.action === "include" && !line.itemId;
  const variants = isNew ? line.newItemVariants : line.variants;
  const commitQty = () => {
    if (qtyText === null) return;
    const n = Math.floor(Number(qtyText));
    setQtyText(null);
    if (Number.isFinite(n) && n >= 0 && n !== line.qty) patch({ qty: n });
  };
  const saveNew = (e: FormEvent) => {
    e.preventDefault();
    patch({ action: "new_item", newItemName: newName.trim(), newItemVariants: newVariants.split(",").map((v) => v.trim()).filter(Boolean) });
    setAdding(false);
  };

  return (
    <tr className={leftOut ? "opacity-60" : ""}>
      <td className="align-top">
        {/* what the app made of the line */}
        {!unknown && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`font-medium ${leftOut ? "line-through" : ""}`}>
              {isNew ? line.newItemName : line.itemId ? line.item : (line.name || "Not readable")}
            </span>
            {isNew && <span className="pill pill-pri">New catalog item</span>}
            {leftOut && <span className="pill">Left out</span>}
            {!leftOut && line.needs && <span className="pill pill-att" title={line.needs}><Icon name="clock" size={12} />Not sure · {line.needs}</span>}
            {!leftOut && !line.needs && line.matchedBy === "alias" && <span className="pill" title="Matched through one of the client's own names for this item">alias</span>}
          </div>
        )}

        {/* unknown item: the three ways out */}
        {unknown && !readOnly && (
          <div className="rounded-lg border border-att/40 bg-att/[0.07] p-3 flex flex-col gap-2.5">
            <div className="text-[13px]">
              <span className="font-medium text-attfg">{line.name ? `“${line.name}” is not in your catalog` : "This line could not be read"}</span>
              <span className="text-mut"> · {line.needs || "Decide what to do with it"}</span>
            </div>
            {line.suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] text-mut">Did they mean</span>
                {line.suggestions.map((s) => (
                  <button key={s.itemId} type="button" className="chip" disabled={busy} onClick={() => patch({ itemId: s.itemId })}>{s.name}</button>
                ))}
              </div>
            )}
            {adding ? (
              <form onSubmit={saveNew} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] items-end">
                <Field label="Catalog name"><input className="inp" required minLength={2} maxLength={120} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus /></Field>
                <Field label="Variants (optional)"><input className="inp" placeholder="Black, White" value={newVariants} onChange={(e) => setNewVariants(e.target.value)} /></Field>
                <div className="flex gap-2">
                  <button type="submit" className="btn btn-pri btn-sm" disabled={busy}>Use new item</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(false)}>Back</button>
                </div>
              </form>
            ) : (
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] items-center">
                <ItemPicker items={items} value="" onPick={(i) => { if (i) patch({ itemId: i.id }); }} />
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAdding(true)}><Icon name="plus" size={14} />Add new item</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => patch({ action: "leave_out" })}>Leave it out</button>
              </div>
            )}
          </div>
        )}
        {unknown && readOnly && <span className="font-medium text-attfg">{line.name || "Not readable"}</span>}

        {/* change the item of a matched line */}
        {picking && !readOnly && (
          <div className="mt-2 max-w-sm"><ItemPicker items={items} value="" autoFocus onPick={(i) => { if (i) { patch({ itemId: i.id }); setPicking(false); } }} /></div>
        )}

        {/* the raw line(s), exactly as written */}
        {line.raws.length > 0
          ? <div className="font-mono text-[11.5px] text-dim mt-1.5 whitespace-pre-wrap break-words">{line.raws.join("\n")}</div>
          : <div className="text-[11.5px] text-dim mt-1.5">Added by hand{line.note ? ` · ${line.note}` : ""}</div>}
        {line.raws.length > 1 && <div className="text-[11.5px] text-mut mt-0.5">Written {line.raws.length} times: merged into one line</div>}
      </td>

      <td className="align-top w-[150px]">
        {variants.length > 0 && !leftOut ? (
          readOnly ? <span>{line.variant || "–"}</span> : (
            <select className={`inp !h-8 !py-0 ${line.variant ? "" : "!border-att"}`} aria-label="Variant" value={line.variant} disabled={busy} onChange={(e) => patch({ variant: e.target.value })}>
              <option value="">Pick a variant</option>
              {variants.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          )
        ) : <span className="text-dim">{line.variant || "–"}</span>}
      </td>

      <td className="align-top w-[150px]">
        {readOnly || leftOut ? (
          <span className="tabular-nums">{line.qty > 0 ? line.qty.toLocaleString("en-IN") : "–"}</span>
        ) : (
          <div className="inline-flex items-center rounded-lg border border-line overflow-hidden">
            <button type="button" aria-label="One less" className="w-7 h-8 grid place-items-center text-mut hover:bg-s2 disabled:opacity-40" disabled={busy || line.qty <= 1} onClick={() => patch({ qty: line.qty - 1 })}>−</button>
            <input
              className={`w-14 h-8 text-center tabular-nums bg-transparent outline-none border-x border-line ${line.qty < 1 ? "text-attfg" : ""}`} inputMode="numeric" aria-label="Quantity"
              value={qtyText ?? String(line.qty)} onChange={(e) => setQtyText(e.target.value.replace(/\D/g, ""))} onBlur={commitQty}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            />
            <button type="button" aria-label="One more" className="w-7 h-8 grid place-items-center text-mut hover:bg-s2 disabled:opacity-40" disabled={busy} onClick={() => patch({ qty: line.qty + 1 })}>+</button>
          </div>
        )}
        {line.packOf > 1 && line.qty > 0 && <div className="text-[11.5px] text-mut mt-1">{line.note || `× ${line.packOf}`} = {pcs(line.pieces)}</div>}
      </td>

      {!readOnly && (
        <td className="align-top text-right whitespace-nowrap w-[1%]">
          <div className="inline-flex flex-wrap justify-end gap-1.5">
            {line.action === "include" && line.itemId && line.needs && line.qty >= 1 && (variants.length === 0 || line.variant) && (
              <button type="button" className="btn btn-pri btn-sm" disabled={busy} onClick={() => patch({})} title="This is the right item"><Icon name="check" size={14} />Confirm</button>
            )}
            {line.action === "include" && line.itemId && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setPicking((v) => !v)}>{picking ? "Cancel" : "Change item"}</button>
            )}
            {isNew && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => patch({ action: "include", itemId: null })}>Undo</button>}
            {leftOut
              ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => patch({ action: "include" })}>Put back</button>
              : !unknown && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => patch({ action: "leave_out" })}>Leave out</button>}
          </div>
        </td>
      )}
    </tr>
  );
}

/* ---------- dialogs ---------- */

function EditDialog({ d, clients, today, error, onClose, onSave }: {
  d: Detail; clients: ClientLite[]; today: string; error: string; onClose: () => void; onSave: (p: DraftPatch) => Promise<boolean>;
}) {
  const [clientId, setClientId] = useState(d.clientId ?? "");
  const [ref, setRef] = useState(d.ref);
  const [type, setType] = useState<string>(d.type);
  const [dueDate, setDueDate] = useState(d.dueDate);
  const [busy, setBusy] = useState(false);
  const isAdd = d.command === "add";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const p: DraftPatch = {};
    if (!isAdd && clientId && clientId !== (d.clientId ?? "")) p.clientId = clientId;
    if (!isAdd && ref.trim() !== d.ref) p.ref = ref.trim();
    if (!isAdd && type !== d.type) p.type = type;
    if (!isAdd && dueDate !== d.dueDate) p.dueDate = dueDate;
    const ok = Object.keys(p).length === 0 || (await onSave(p));
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Dialog title="Edit draft" size="sm" onClose={onClose} sub={isAdd ? `These lines go onto order ${d.targetOrder?.ref ?? d.ref}; its client, reference and dates stay as they are.` : "Each value shows where it came from once saved."}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Banner text={error} />
        <Field label="Client">
          <select className="inp" required value={clientId} disabled={isAdd} onChange={(e) => setClientId(e.target.value)}>
            <option value="" disabled>Pick the client</option>
            {clients.filter((c) => c.active || c.id === d.clientId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Reference"><input className="inp" maxLength={80} value={ref} disabled={isAdd} onChange={(e) => setRef(e.target.value)} placeholder="e.g. PO-2311" /></Field>
          <Field label="Type">
            <select className="inp" value={type} disabled={isAdd} onChange={(e) => setType(e.target.value)}>
              <option value="small">Small</option><option value="bulk">Bulk</option>
            </select>
          </Field>
        </div>
        <Field label="Due date" hint={`Order date ${fmtDay(d.orderDate, today)}`}>
          <input type="date" className="inp" required min={d.orderDate} value={dueDate} disabled={isAdd} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-pri" disabled={busy || isAdd}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function RejectDialog({ reasons, error, onClose, onReject }: { reasons: string[]; error: string; onClose: () => void; onReject: (reason: string, note: string) => Promise<boolean> }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await onReject(reason, note);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Dialog title="Reject this draft" size="sm" onClose={onClose} sub="The message is kept; no order is made.">
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Banner text={error} />
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="lbl mb-1.5">Why</legend>
          {reasons.map((r) => (
            <label key={r} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[13.5px] cursor-pointer ${reason === r ? "border-pri bg-pri/[0.06]" : "border-line hover:bg-s2"}`}>
              <input type="radio" name="reason" required value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--pri)]" />
              {REJECT_LABEL[r] ?? r}
            </label>
          ))}
        </fieldset>
        <Field label="Note (optional)"><input className="inp" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. already entered as PO-2311" /></Field>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-pri" disabled={busy || !reason}>{busy ? "Rejecting…" : "Reject draft"}</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------- the review pane ---------- */

export function DraftReview({ d, clients, items, today, rejectReasons, onChange, onDone }: {
  d: Detail; clients: ClientLite[]; items: ItemLite[]; today: string; rejectReasons: string[];
  /** The draft changed but is still in the same list. */
  onChange: (d: Detail) => void;
  /** The draft was approved or rejected. */
  onDone: (d: Detail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<null | "edit" | "reject">(null);
  const [addItem, setAddItem] = useState("");
  const [addQty, setAddQty] = useState("");

  const pending = d.status === "pending";
  // Shared items plus this client's own models.
  const pickable = items.filter((i) => i.active && (!i.clientId || i.clientId === d.clientId));

  async function call<T>(p: Promise<T>, then: (r: T) => void): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      then(await p);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const save = (p: DraftPatch) => call(api<Detail>(`/whatsapp/drafts/${d.id}`, { method: "PATCH", body: p }), onChange);
  const patchLine = (id: string) => (p: LinePatch) => { void save({ lines: [{ id, ...p }] }); };
  const approve = () => call(api<Detail>(`/whatsapp/drafts/${d.id}/approve`, { method: "POST" }), onDone);
  const reject = (reason: string, note: string) => call(api<Detail>(`/whatsapp/drafts/${d.id}/reject`, { method: "POST", body: { reason, note: note || undefined } }), onDone);
  const addLine = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await save({ lines: [{ itemId: addItem, qty: Number(addQty) }] });
    if (ok) { setAddItem(""); setAddQty(""); }
  };

  const included = d.lines.filter((l) => l.action !== "leave_out");
  const title = d.client || (d.clientNameRaw ? `“${d.clientNameRaw}”` : "Client not known");

  return (
    <div className="card flex flex-col min-w-0">
      <div className="flex flex-wrap items-start gap-3 px-5 py-4 border-b border-line">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={`font-semibold text-[16px] truncate ${d.client ? "" : "text-attfg"}`}>{title}</h2>
            {d.command === "add" && <span className="pill pill-pri">Adds to order {d.targetOrder?.ref}</span>}
            {d.status === "approved" && <span className="pill pill-ok">{d.autoApproved ? "Approved automatically" : "Approved"}</span>}
            {d.status === "rejected" && <span className="pill pill-urg">Rejected · {REJECT_LABEL[d.rejectReason] ?? d.rejectReason}</span>}
          </div>
          <div className="text-[12.5px] text-mut mt-1">
            {d.via === "webhook" ? "Received on WhatsApp" : `Pasted${d.createdBy ? ` by ${d.createdBy}` : ""}`} · {fmtStamp(d.receivedAt)} · {ROUTE_LABEL[d.route]}
          </div>
        </div>
        {pending && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setDialog("edit")}>Edit</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setDialog("reject")}>Reject</button>
            <button type="button" className="btn btn-pri btn-sm" disabled={busy || d.blockers.length > 0} onClick={approve} title={d.blockers.join(" · ") || undefined}>
              <Icon name="check" size={15} />{busy ? "Working…" : d.command === "add" ? "Approve and add" : "Approve"}
            </button>
          </div>
        )}
      </div>

      <div className="px-5 py-4 flex flex-col gap-4">
        {!dialog && <Banner text={error} />}

        {d.status === "approved" && d.confirmation && (
          <ConfirmationCard
            c={d.confirmation} order={d.order} onChange={(c) => onChange({ ...d, confirmation: c })}
            onRefresh={() => { api<Detail>(`/whatsapp/drafts/${d.id}`).then(onChange).catch((e) => setError(e.message)); }}
          />
        )}
        {d.status === "approved" && d.leftOut.length > 0 && (
          <p className="text-[13px] text-mut">Left out and told to the client: <span className="text-fg">{d.leftOut.join(", ")}</span></p>
        )}
        {d.status === "rejected" && (
          <p className="text-[13px] text-mut">
            Rejected by {d.rejectedBy || "someone"} on {fmtStamp(d.rejectedAt)}: <span className="text-fg">{REJECT_LABEL[d.rejectReason] ?? d.rejectReason}</span>{d.rejectNote && <> · “{d.rejectNote}”</>}
          </p>
        )}

        {pending && d.blockers.length > 0 && (
          <div className="rounded-lg border border-att/40 bg-att/10 px-3.5 py-2.5 text-[13px] text-attfg flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">Before you can approve:</span>
            <span>{d.blockers.join(" · ")}</span>
            {!d.clientId && <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={() => setDialog("edit")}>Pick the client</button>}
          </div>
        )}
        {pending && d.duplicateWarnings.length > 0 && (
          <div className="rounded-lg border border-att/40 bg-att/10 px-3.5 py-2.5 text-[13px] text-attfg">
            <div className="font-medium flex items-center gap-1.5"><Icon name="layers" size={15} />Possible duplicate</div>
            <ul className="mt-1 flex flex-col gap-0.5">{d.duplicateWarnings.map((w) => <li key={w.orderId + w.type}>{w.message}</li>)}</ul>
          </div>
        )}
        {pending && d.notes.map((n) => <Banner key={n} tone="att" text={n} />)}

        {/* the original message, above the parsed lines */}
        <section className="rounded-[10px] border border-line bg-bg/60 p-3.5 flex flex-col gap-2">
          {d.quotedBody && <Bubble body={d.quotedBody} caption="The client's message" />}
          {d.message && <Bubble body={d.message.body} mine={!!d.quotedBody || d.message.direction === "out"} caption={`${d.message.via === "webhook" ? "WhatsApp" : "Pasted"} · ${fmtStamp(d.message.receivedAt)}`} />}
        </section>

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <HeaderField label="Client" source={d.clientSource}>{d.client || <span className="text-attfg">Not picked</span>}</HeaderField>
          <HeaderField label="Reference" source={d.ref ? d.refSource : undefined}>{d.ref || <span className="text-dim font-normal">none</span>}</HeaderField>
          <HeaderField label="Type" source={d.typeSource}><span className="capitalize">{d.type}</span></HeaderField>
          <HeaderField label="Due date" source={d.dueSource}><span className="tabular-nums">{fmtDay(d.dueDate, today)}</span></HeaderField>
        </section>

        <section>
          <div className="flex items-baseline gap-2 mb-2">
            <h3 className="font-semibold text-[14px]">Parsed lines</h3>
            <span className="text-[12.5px] text-mut tabular-nums">{included.length} of {d.lines.length} on the order · {pcs(d.pieces)}</span>
          </div>
          <div className="rounded-lg border border-line overflow-x-auto">
            <table className="tbl min-w-[640px]">
              <thead><tr><th>Item</th><th>Variant</th><th>Quantity</th>{pending && <th />}</tr></thead>
              <tbody>
                {d.lines.map((l) => <LineRow key={l.id} line={l} items={pickable} readOnly={!pending} busy={busy} patch={patchLine(l.id)} />)}
              </tbody>
            </table>
          </div>
          {pending && (
            <form onSubmit={addLine} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px_auto] items-center">
              <ItemPicker items={pickable} value={addItem} onPick={(i) => setAddItem(i?.id ?? "")} />
              <input className="inp tabular-nums" inputMode="numeric" placeholder="Quantity" aria-label="Quantity" value={addQty} onChange={(e) => setAddQty(e.target.value.replace(/\D/g, ""))} />
              <button type="submit" className="btn btn-ghost btn-sm !h-9" disabled={busy || !addItem || !(Number(addQty) >= 1)}><Icon name="plus" size={14} />Add a line</button>
            </form>
          )}
        </section>
      </div>

      {dialog === "edit" && <EditDialog d={d} clients={clients} today={today} error={error} onClose={() => setDialog(null)} onSave={save} />}
      {dialog === "reject" && <RejectDialog reasons={rejectReasons} error={error} onClose={() => setDialog(null)} onReject={reject} />}
    </div>
  );
}
