"use client";

import { ApiError, token } from "@/lib/api";
import type { Share } from "../orders/shared";

/* ---------- types: what the Billing API sends ---------- */

export interface Summary {
  owed: number; overdue: number; billedThisMonth: number; receivedThisMonth: number;
  billsReadyToSend: number; priceMissingBills: number; overdueBills: number; draftBills: number; today: string;
}
export interface BillLine {
  id: string; itemId: string; item: string; variant: string; hsn: string; qty: number; type: "small" | "bulk";
  rate: number | null; amount: number; priceMissing: boolean; orderRef: string | null;
}
export interface BillRow {
  id: string; number: string; clientId: string; client: string; parcelId: string; date: string; dueOn: string;
  status: "draft" | "ready" | "sent" | "cancelled"; holdReasons: string[];
  subtotal: number; extraLabel: string; extraAmount: number; gstRate: number; taxMode: "" | "intra" | "inter";
  cgst: number; sgst: number; igst: number; total: number;
  amountReceived: number; balance: number; paidStatus: "unpaid" | "part_paid" | "paid"; overdue: boolean; daysOverdue: number; paidOn: string | null;
  sentAt: string | null; cancelReason: string; priceMissing: number; pieces: number; orderRefs: string[]; lines: BillLine[];
}
export type Prepared = Share & { reason: string };
export interface BillDetail extends BillRow {
  clientDetails: { legalName: string; gstin: string; state: string; billingAddress: string; paymentTermsDays: number };
  parcel: { shippedOn: string; deliveredOn: string | null; courier: string; awb: string } | null;
  payments: { id: string; date: string; mode: string; reference: string; amount: number }[];
  canReplace: boolean; message: Prepared | null; reminder: Prepared | null;
}
export interface PaymentRow {
  id: string; clientId: string; client: string; date: string; amount: number; mode: "upi" | "bank" | "cash"; reference: string;
  tdsDeducted: number; note: string; allocations: { billId: string; number: string; amount: number }[]; unallocated: number;
}
export interface Preview {
  total: number; unallocated: number;
  allocations: { billId: string; number: string; balanceBefore: number; amount: number; balanceAfter: number; paidStatusAfter: string }[];
  openBills: { id: string; number: string; date: string; dueOn: string; total: number; balance: number; overdue: boolean; allocated: number }[];
}
export interface PriceRow {
  id: string; clientId: string; client: string; itemId: string; item: string; variant: string;
  small: number | null; bulk: number | null; updatedAt: string; updatedBy: string;
}
export interface HistoryRow {
  id: string; priceId: string; client: string; item: string; variant: string; field: "small" | "bulk";
  old: number | null; new: number | null; at: string; by: string; source: string;
}
export interface Statement {
  clientId: string; client: string; from: string; to: string; opening: number;
  rows: { date: string; kind: "bill" | "payment"; id: string; ref: string; detail: string; debit: number; credit: number; tds: number; balance: number }[];
  billed: number; received: number; tds: number; closing: number; message: Prepared;
}
export interface ClientOpt { id: string; name: string; active: boolean; defaultOrderType: "small" | "bulk" }
export interface ItemOpt { id: string; name: string; variants: string[]; clientId: string | null; active: boolean }

/* ---------- labels ---------- */

export const BILL_STATUS: Record<string, { label: string; pill: string }> = {
  draft: { label: "Draft", pill: "pill-att" },
  ready: { label: "Ready to send", pill: "pill-pri" },
  sent: { label: "Sent", pill: "pill-info" },
  cancelled: { label: "Cancelled", pill: "" },
};
export const MODE: Record<string, string> = { upi: "UPI", bank: "Bank transfer", cash: "Cash" };
export const SOURCE: Record<string, string> = { edit: "Edited", percent: "% change", import: "CSV import", bill: "Asked on a bill" };

/** Rupees with paise: ₹1,23,456.78 */
export const rs = (n: number) =>
  (n < 0 ? "-₹" : "₹") + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const owes = (b: { status: string }) => b.status === "ready" || b.status === "sent";

/** Paid / part paid / overdue as pills. Drafts and cancelled bills have none. */
export function PaidPill({ bill }: { bill: Pick<BillRow, "status" | "paidStatus" | "overdue" | "daysOverdue" | "balance"> }) {
  if (!owes(bill)) return <span className="text-dim">–</span>;
  if (bill.paidStatus === "paid") return <span className="pill pill-ok">Paid</span>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {bill.paidStatus === "part_paid"
        ? <span className="pill pill-att" title={`${rs(bill.balance)} short`}>Part paid</span>
        : <span className="pill">Unpaid</span>}
      {bill.overdue && <span className="pill pill-urg">Overdue {bill.daysOverdue}d</span>}
    </span>
  );
}

/* ---------- the routes that answer with a document, not JSON ----------
 * They need the bearer token like everything else, so a plain link will not
 * do: fetch with the token, then hand the browser a Blob. */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

async function fetchText(path: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token.get() ?? ""}` } });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError((Array.isArray(data?.message) ? data.message[0] : data?.message) || "Something went wrong", res.status);
  }
  return res.text();
}

/** Opens a print-ready page (bill or statement) in a new tab and brings up the Print / Save as PDF dialog. */
export async function openPrintable(path: string) {
  // Open the tab first, inside the click, so the browser does not treat it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const html = await fetchText(path);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
    if (!tab) {
      window.location.assign(url);
      return;
    }
    tab.location.replace(url);
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      try {
        if (tab.closed || tries > 50) window.clearInterval(timer);
        else if (tab.location.href === url && tab.document.readyState === "complete") {
          window.clearInterval(timer);
          tab.focus();
          tab.print();
        }
      } catch {
        window.clearInterval(timer); // the page is still there: Ctrl+P prints it
      }
    }, 200);
  } catch (e) {
    tab?.close();
    throw e;
  }
}

/** Saves a text answer (the price list CSV) as a file. */
export async function downloadText(path: string, filename: string, type: string) {
  const text = await fetchText(path);
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: readonly (readonly [T, string, number?])[]; value: T; onChange: (t: T) => void;
}) {
  return (
    <div role="tablist" className="flex flex-wrap gap-0.5 p-0.5 rounded-lg bg-s1 border border-line w-fit max-w-full">
      {tabs.map(([key, label, count]) => (
        <button key={key} role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={`h-7 px-2.5 rounded-md text-[12.5px] font-medium whitespace-nowrap ${value === key ? "bg-s3 text-fg" : "text-mut hover:text-fg"}`}>
          {label}{count !== undefined && <span className="ml-1.5 tabular-nums text-dim">{count}</span>}
        </button>
      ))}
    </div>
  );
}
