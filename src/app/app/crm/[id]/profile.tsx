"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";
import { ClientFields, ErrorBox, Field, IconButton, Section, clientBody, str, type ClientDetail, type Contact } from "../shared";

type Editing = { kind: "profile" } | { kind: "contact"; contact: Contact | null } | null;

/** Legal and billing details, and the people at the client. */
export function ProfileSection({ client, canEdit, onChanged }: { client: ClientDetail; canEdit: boolean; onChanged: () => void }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [busy, setBusy] = useState(false);

  const open = (next: Editing) => { setError(""); setPageError(""); setEditing(next); };

  async function save(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(path, { method, body });
      setEditing(null);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const act = (path: string, method: string, body?: unknown) => {
    setPageError("");
    api(path, { method, body }).then(onChanged).catch((e) => setPageError(e.message));
  };

  function saveContact(e: FormEvent<HTMLFormElement>, contact: Contact | null) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: str(f.get("name")), role: str(f.get("role")), phone: str(f.get("phone")),
      whatsappOptIn: f.get("whatsappOptIn") === "on",
      receivesUpdates: f.get("receivesUpdates") === "on",
      receivesBills: f.get("receivesBills") === "on",
    };
    save(contact ? `/contacts/${contact.id}` : `/clients/${client.id}/contacts`, contact ? "PATCH" : "POST", body);
  }

  const facts: [string, string][] = [
    ["Legal name", client.legalName],
    ["GSTIN", client.gstin],
    ["State", client.state],
    ["Billing address", client.billingAddress],
    ["Shipping", client.shippingAddresses.join("\n")],
    ["Payment terms", `${client.paymentTermsDays} days`],
    ["Usual order", client.defaultOrderType === "bulk" ? "Bulk" : "Small"],
    ["Tags", client.tags.join(", ")],
    ["Found you via", client.source],
    ["Remarks", client.notes],
  ];

  return (
    <Section
      id="profile" title="Profile and contacts"
      actions={canEdit && <button className="btn btn-sm btn-ghost" onClick={() => open({ kind: "profile" })}>Edit profile</button>}
    >
      <dl className="px-4 py-3 grid grid-cols-[108px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-mut">{label}</dt>
            <dd className={`whitespace-pre-line break-words ${value ? "" : "text-dim"}`}>{value || "Not added"}</dd>
          </div>
        ))}
      </dl>

      <div className="border-t border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="lbl flex-1">Contacts</h3>
          {canEdit && <button className="btn btn-sm btn-ghost" onClick={() => open({ kind: "contact", contact: null })}><Icon name="plus" size={14} />Add contact</button>}
        </div>
        {client.contacts.length === 0 && <p className="text-[13px] text-mut mt-1.5">No contacts yet. Add the person who places orders and the one who gets bills.</p>}
        <ul className="divide-y divide-line">
          {client.contacts.map((p) => (
            <li key={p.id} className="py-2.5 flex items-start gap-1">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[13.5px]">{p.name}{p.role && <span className="text-mut font-normal"> · {p.role}</span>}</div>
                <div className="text-[12.5px] text-mut">{p.phone || "No phone"}</div>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className={`pill !h-5 !text-[11px] ${p.whatsappOptIn ? "pill-ok" : ""}`}>{p.whatsappOptIn ? "WhatsApp opt-in" : "No WhatsApp opt-in"}</span>
                  {p.receivesUpdates && <span className="pill !h-5 !text-[11px]">Updates</span>}
                  {p.receivesBills && <span className="pill !h-5 !text-[11px]">Bills</span>}
                </div>
              </div>
              {canEdit && (
                <>
                  <IconButton label={`Edit ${p.name}`} icon="gear" onClick={() => open({ kind: "contact", contact: p })} />
                  <IconButton label={`Remove ${p.name}`} icon="x" danger
                    onClick={() => { if (confirm(`Remove ${p.name} from ${client.name}?`)) act(`/contacts/${p.id}`, "DELETE"); }} />
                </>
              )}
            </li>
          ))}
        </ul>
        <ErrorBox text={pageError} />
        {canEdit && (
          <button className={`btn btn-sm btn-ghost mt-1 ${client.active ? "!text-urgfg" : ""}`}
            onClick={() => { if (!client.active || confirm(`Archive ${client.name}? Their history is kept and you can restore them.`)) act(`/clients/${client.id}`, "PATCH", { active: !client.active }); }}>
            {client.active ? "Archive client" : "Restore client"}
          </button>
        )}
      </div>

      {editing?.kind === "profile" && (
        <Modal title="Edit profile" onClose={() => setEditing(null)}>
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(`/clients/${client.id}`, "PATCH", clientBody(new FormData(e.currentTarget))); }}>
            <ClientFields c={client} />
            <ErrorBox text={error} />
            <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
          </form>
        </Modal>
      )}
      {editing?.kind === "contact" && (
        <Modal title={editing.contact ? "Edit contact" : "Add a contact"} onClose={() => setEditing(null)}>
          <form className="flex flex-col gap-4" onSubmit={(e) => saveContact(e, editing.contact)}>
            <Field label="Name"><input name="name" required minLength={2} autoFocus defaultValue={editing.contact?.name} className="inp" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Role"><input name="role" defaultValue={editing.contact?.role} className="inp" placeholder="e.g. owner" /></Field>
              <Field label="Phone"><input name="phone" type="tel" defaultValue={editing.contact?.phone} className="inp" /></Field>
            </div>
            <div className="flex flex-col gap-2 text-[13.5px]">
              <label className="flex items-center gap-2"><input type="checkbox" name="whatsappOptIn" defaultChecked={editing.contact?.whatsappOptIn ?? false} className="accent-pri" />WhatsApp opt-in (needed before any WhatsApp message)</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="receivesUpdates" defaultChecked={editing.contact?.receivesUpdates ?? true} className="accent-pri" />Gets order updates</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="receivesBills" defaultChecked={editing.contact?.receivesBills ?? false} className="accent-pri" />Gets bills</label>
            </div>
            <ErrorBox text={error} />
            <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : editing.contact ? "Save contact" : "Add contact"}</button>
          </form>
        </Modal>
      )}
    </Section>
  );
}
