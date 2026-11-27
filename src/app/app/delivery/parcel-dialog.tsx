"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, DELIVERY_STATUS, Dialog, MessageBox, NEXT_STEP, fmtDay, fmtStamp, itemLabel, type Share } from "../orders/shared";
import type { DeliveryMeta } from "./log-parcel";

export interface ParcelRow {
  id: string; clientId: string; client: string; locationId: string; location: string; shippedOn: string;
  courier: "shiprocket" | "local"; awb: string; trackingLink: string | null; trackingSentAt: string | null;
  deliveryStatus: string; deliveredOn: string | null; expectedBy: string; late: boolean; daysTaken: number | null;
  billId: string | null; note: string; pieces: number; orderRefs: string[];
  lines: { id: string; item: string; variant: string; qty: number; orderRef: string | null; extra: boolean }[];
}
interface ParcelDetail extends ParcelRow {
  trackingEvents: { id: string; status: string; location: string; at: string; source: string }[];
  message: Share & { sentAt: string | null };
}

/** One parcel: what is inside, where it is, and the shipped message for the client. */
export function ParcelDialog({ id, meta, canEdit, onClose, onChanged }: {
  id: string; meta: DeliveryMeta; canEdit: boolean; onClose: () => void; onChanged: () => void;
}) {
  const [parcel, setParcel] = useState<ParcelDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editAwb, setEditAwb] = useState(false);

  const load = useCallback(() => {
    api<ParcelDetail>(`/parcels/${id}`).then(setParcel).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function run(p: Promise<ParcelDetail | { ok: boolean }>, closeAfter = false) {
    setBusy(true);
    setError("");
    try {
      const res = await p;
      onChanged();
      if (closeAfter) onClose();
      else if ("id" in res) setParcel(res);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const setStatus = (status: string) => run(api<ParcelDetail>(`/parcels/${id}/status`, { method: "POST", body: { status } }));
  function saveAwb(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const awb = String(new FormData(e.currentTarget).get("awb") ?? "").trim();
    run(api<ParcelDetail>(`/parcels/${id}`, { method: "PATCH", body: { awb } })).then((ok) => { if (ok) setEditAwb(false); });
  }

  const st = parcel ? DELIVERY_STATUS[parcel.deliveryStatus] ?? DELIVERY_STATUS.booked : null;
  const next = parcel ? NEXT_STEP[parcel.deliveryStatus] : undefined;
  const moving = !!parcel && parcel.deliveryStatus !== "delivered" && parcel.deliveryStatus !== "returned";

  return (
    <Dialog
      size="md" onClose={onClose}
      title={parcel ? <span className="flex flex-wrap items-center gap-2">Parcel to {parcel.client}{st && <span className={`pill ${st.pill}`}>{st.label}</span>}{parcel.late && moving && <span className="pill pill-urg">Late</span>}</span> : "Parcel"}
      sub={parcel && <>Shipped {fmtDay(parcel.shippedOn, meta.today)}{meta.locations.length > 1 && ` from ${parcel.location}`} · {parcel.pieces} pieces{parcel.orderRefs.length > 0 && ` · order ${parcel.orderRefs.join(", ")}`}</>}
    >
      {!parcel ? (
        error ? <Banner text={error} /> : <div className="h-56 rounded-lg bg-s2 animate-pulse" />
      ) : (
        <div className="flex flex-col gap-6">
          <Banner text={error} />

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-line p-3.5">
            <div>
              <div className="lbl !text-[10.5px]">Courier</div>
              <div className="text-[13.5px] mt-1">{parcel.courier === "local" ? "Local delivery" : "Shiprocket"}</div>
            </div>
            <div className="min-w-0">
              <div className="lbl !text-[10.5px]">AWB</div>
              <div className="text-[13.5px] mt-1 font-mono truncate">
                {parcel.trackingLink ? <a className="text-pri hover:underline" href={parcel.trackingLink} target="_blank" rel="noopener noreferrer">{parcel.awb}</a> : "–"}
                {canEdit && parcel.courier === "shiprocket" && !editAwb && <button className="ml-2 font-sans text-[12px] text-mut hover:text-pri" onClick={() => setEditAwb(true)}>Fix</button>}
              </div>
            </div>
            <div>
              <div className="lbl !text-[10.5px]">Expected by</div>
              <div className="text-[13.5px] mt-1 tabular-nums">{fmtDay(parcel.expectedBy, meta.today)}</div>
            </div>
            <div>
              <div className="lbl !text-[10.5px]">Delivered</div>
              <div className="text-[13.5px] mt-1 tabular-nums">
                {parcel.deliveredOn ? <>{fmtDay(parcel.deliveredOn, meta.today)} <span className="text-mut">· {parcel.daysTaken === 0 ? "same day" : `${parcel.daysTaken} ${parcel.daysTaken === 1 ? "day" : "days"}`}</span></> : "–"}
              </div>
            </div>
            {editAwb && (
              <form onSubmit={saveAwb} className="col-span-2 sm:col-span-4 flex gap-2">
                <input name="awb" className="inp font-mono" defaultValue={parcel.awb} maxLength={60} autoFocus aria-label="AWB" />
                <button className="btn btn-pri btn-sm !h-9" disabled={busy}>Save</button>
                <button type="button" className="btn btn-ghost btn-sm !h-9" onClick={() => setEditAwb(false)}>Cancel</button>
              </form>
            )}
            {parcel.note && <p className="col-span-2 sm:col-span-4 text-[13px] text-mut border-t border-line pt-2.5">{parcel.note}</p>}
          </section>

          <section>
            <h3 className="font-semibold text-[14px] mb-2">In the parcel</h3>
            <ul className="rounded-lg border border-line divide-y divide-line">
              {parcel.lines.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-3.5 py-2">
                  <div className="min-w-0 flex-1 text-[13.5px]">
                    <span className="font-medium">{itemLabel(l.item, l.variant)}</span>
                    <span className="text-mut"> · {l.extra ? "extra, on no order" : `order ${l.orderRef}`}</span>
                  </div>
                  <span className="tabular-nums font-medium">{l.qty}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="font-semibold text-[14px] mb-2">Tracking</h3>
            {parcel.courier === "shiprocket" && !meta.courierTracking && moving && (
              <p className="text-[12.5px] text-mut mb-2.5">Shiprocket is not connected yet, so the status is updated here by hand.</p>
            )}
            <ol className="flex flex-col gap-2.5 mb-3">
              {parcel.trackingEvents.map((e) => (
                <li key={e.id} className="flex items-center gap-2.5 text-[13.5px]">
                  <span className={`dot ${e.status === "delivered" ? "dot-ok" : e.status === "returned" ? "dot-urgent" : "dot-info"}`} />
                  <span className="font-medium">{DELIVERY_STATUS[e.status]?.label ?? e.status}</span>
                  <span className="text-mut text-[12.5px]">{fmtStamp(e.at)}{e.location && ` · ${e.location}`}</span>
                </li>
              ))}
            </ol>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                {next && next !== "delivered" && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setStatus(next)}><Icon name="arrow" size={14} />{DELIVERY_STATUS[next].label}</button>}
                {moving && <button className="btn btn-pri btn-sm" disabled={busy} onClick={() => setStatus("delivered")}><Icon name="check" size={14} />Mark delivered</button>}
                {parcel.deliveryStatus !== "returned" && !parcel.billId && (
                  <button className="btn btn-ghost btn-sm !text-urgfg" disabled={busy} onClick={() => { if (confirm("Mark this parcel as returned to sender?")) setStatus("returned"); }}>Returned</button>
                )}
                {parcel.deliveryStatus === "returned" && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setStatus("in_transit")}>Back in transit</button>}
              </div>
            )}
          </section>

          <section>
            <div className="flex items-center gap-2 mb-2">
              <h3 className="font-semibold text-[14px] flex-1">Shipped message</h3>
              {parcel.trackingSentAt
                ? <span className="pill pill-ok"><Icon name="check" size={13} />Sent {fmtStamp(parcel.trackingSentAt)}</span>
                : <span className="pill">Not sent yet</span>}
            </div>
            <MessageBox share={parcel.message}>
              {canEdit && (
                <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(api<ParcelDetail>(`/parcels/${id}/message-sent`, { method: "POST" }))}>
                  <Icon name="check" size={15} />{parcel.trackingSentAt ? "Mark as sent again" : "Mark as sent"}
                </button>
              )}
            </MessageBox>
          </section>

          {canEdit && !parcel.billId && (
            <button
              className="self-start text-[12.5px] text-mut hover:text-urgfg" disabled={busy}
              onClick={() => { if (confirm("Remove this parcel? Its pieces go back into printed stock.")) run(api<{ ok: boolean }>(`/parcels/${id}`, { method: "DELETE" }), true); }}
            >
              Logged by mistake? Remove this parcel
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}
