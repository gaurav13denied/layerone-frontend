"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";

/* Edit and delete for one printer, edit for a printer account, and the list of deleted printers. */

export interface EditablePrinter { id: string; name: string; model: string; location: string; hasAMS: boolean; active: boolean }
export interface EditableAccount { id: string; label: string; connection: string; identifier: string; location: string; linked: boolean }
export interface RemovedPrinter { id: string; accountId: string | null; name: string; brand: string; model: string; location: string; removedAt: string }

/** Types whose address the connector reads one printer from. */
const BY_ADDRESS = ["moonraker", "prusalink", "octoprint"];

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function Labelled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-mut">{hint}</span>}
    </label>
  );
}

/** Runs one save and keeps its busy and error state. */
function useSave(done: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (request: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await request();
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

const Problem = ({ error }: { error: string }) => (error ? <p role="alert" className="text-sm text-urgfg">{error}</p> : null);

export function EditPrinterDialog({ printer, modelFromBambu, onClose, onSaved }: {
  printer: EditablePrinter;
  /** The Bambu sync rewrites the model, so it is not offered for editing. */
  modelFromBambu: boolean; onClose: () => void; onSaved: () => void;
}) {
  const { busy, error, run } = useSave(onSaved);
  const [active, setActive] = useState(printer.active);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(() => api(`/printers/${printer.id}`, {
      method: "PATCH",
      body: {
        name: text(f, "name"), location: text(f, "location"), hasAMS: f.get("hasAMS") === "on", active,
        ...(modelFromBambu ? {} : { model: text(f, "model") }),
      },
    }));
  }
  return (
    <Modal title={`Edit ${printer.name}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Labelled label="Printer name"><input name="name" required maxLength={60} className="inp" defaultValue={printer.name} /></Labelled>
        <div className="grid grid-cols-2 gap-3">
          <Labelled label="Model" hint={modelFromBambu ? "Read from Bambu on every sync" : undefined}>
            <input name="model" maxLength={60} className="inp disabled:opacity-60" defaultValue={printer.model} disabled={modelFromBambu} />
          </Labelled>
          <Labelled label="Location"><input name="location" maxLength={60} className="inp" defaultValue={printer.location} /></Labelled>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="hasAMS" defaultChecked={printer.hasAMS} className="accent-pri w-4 h-4" />Has a multi-colour unit (AMS / MMU)</label>
        <Labelled label="Service" hint={active ? "Counted in the weekly plan, the printer calendar and Home." : "Stays listed here, but is left out of the weekly plan, the printer calendar and Home. Syncing does not switch it back on."}>
          <select className="inp" value={active ? "on" : "off"} onChange={(e) => setActive(e.target.value === "on")}>
            <option value="on">Active</option>
            <option value="off">Out of service</option>
          </select>
        </Labelled>
        <Problem error={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save printer"}</button>
      </form>
    </Modal>
  );
}

export function DeletePrinterDialog({ printer, synced, onClose, onDeleted }: {
  printer: EditablePrinter;
  /** Brought in by a Bambu sign-in or the connector. */
  synced: boolean; onClose: () => void; onDeleted: () => void;
}) {
  const { busy, error, run } = useSave(onDeleted);
  return (
    <Modal title={`Delete ${printer.name}?`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <ul className="list-disc pl-5 text-sm flex flex-col gap-1.5">
          <li>It is taken off Printing, new weekly plans, the printer calendar and Home.</li>
          <li>Past print jobs and harvests keep its name. Work already planned on it stays on that plan without a printer, so re-plan the week.</li>
          {synced && <li>Syncing will not add it back. Nothing is changed on the printer itself or in your Bambu account.</li>}
          <li>You can bring it back from <b>Removed printers</b> at the bottom of this page.</li>
        </ul>
        <Problem error={error} />
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Keep it</button>
          <button type="button" className="btn flex-1 !bg-urg !text-white" disabled={busy} onClick={() => run(() => api(`/printers/${printer.id}`, { method: "DELETE" }))}>
            {busy ? "Deleting…" : "Delete printer"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function EditAccountDialog({ account, identifierLabel, onClose, onSaved }: {
  account: EditableAccount; identifierLabel: string; onClose: () => void; onSaved: () => void;
}) {
  const { busy, error, run } = useSave(onSaved);
  const byAddress = BY_ADDRESS.includes(account.connection);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(() => api(`/printer-accounts/${account.id}`, {
      method: "PATCH",
      body: { label: text(f, "label"), location: text(f, "location"), ...(account.linked ? {} : { identifier: text(f, "identifier") }) },
    }));
  }
  return (
    <Modal title="Edit printer account" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Labelled label="Name for this account"><input name="label" required minLength={2} maxLength={80} className="inp" defaultValue={account.label} /></Labelled>
        <Labelled
          label={identifierLabel || "Address or identifier"}
          hint={account.linked
            ? "Signed in to Bambu with this email, so it cannot be changed. To use another email, add it as a new account."
            : byAddress
              ? "A new address keeps the same printer, with its name and history. The connector picks it up in about 2 minutes. If the connector PC stores an API key or password under the old address, update it there too."
              : undefined}
        >
          <input name="identifier" maxLength={200} className="inp font-mono disabled:opacity-60" defaultValue={account.identifier} disabled={account.linked}
            required={byAddress && !!account.identifier} autoComplete="off" />
        </Labelled>
        <Labelled label="Location" hint="Given to printers added from now on. To move a printer you already have, edit that printer.">
          <input name="location" maxLength={60} className="inp" defaultValue={account.location} />
        </Labelled>
        <Problem error={error} />
        <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save account"}</button>
      </form>
    </Modal>
  );
}

export function RemovedPrinters({ printers, accountName, onRestore }: {
  printers: RemovedPrinter[]; accountName: (id: string | null) => string; onRestore: (id: string) => void;
}) {
  if (!printers.length) return null;
  return (
    <details className="card">
      <summary className="cursor-pointer select-none px-3.5 py-3 font-semibold text-[14px]">Removed printers <span className="text-mut font-normal">· {printers.length}</span></summary>
      <ul className="divide-y divide-line border-t border-line">
        {printers.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="font-mono font-medium truncate">{p.name}</div>
              <div className="text-[12.5px] text-mut truncate">
                {[p.brand, p.model, p.location, accountName(p.accountId)].filter(Boolean).join(" · ")}
                {" · deleted "}{new Date(p.removedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              </div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onRestore(p.id)}>Restore</button>
          </li>
        ))}
      </ul>
    </details>
  );
}
