"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

interface Client {
  id: string; name: string; legalName: string; gstin: string; state: string; billingAddress: string;
  shippingAddresses: string[]; defaultOrderType: "small" | "bulk"; paymentTermsDays: number;
  tags: string[]; source: string; notes: string; active: boolean; contactCount: number;
}
interface Contact {
  id: string; name: string; role: string; phone: string;
  whatsappOptIn: boolean; receivesUpdates: boolean; receivesBills: boolean;
}
interface ClientDetail extends Client { contacts: Contact[] }
interface Item {
  id: string; name: string; variants: string[]; aliases: string[];
  clientId: string | null; clientName: string | null; hsn: string; active: boolean;
}

const csv = (v: FormDataEntryValue | null) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const lines = (v: FormDataEntryValue | null) => String(v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();

function ErrorBox({ text }: { text: string }) {
  return text ? <p role="alert" className="text-sm text-urgfg">{text}</p> : null;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1.5"><span className="lbl">{label}</span>{children}</label>;
}

/** Profile fields shared by "Add client" and the client detail editor. */
function ClientFields({ c, disabled }: { c?: Client; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-4 min-w-0">
      <Field label="Name"><input name="name" required minLength={2} defaultValue={c?.name} autoFocus={!c} className="inp" placeholder="Orbit Toys" /></Field>
      <Field label="Legal name (printed on bills)"><input name="legalName" defaultValue={c?.legalName} className="inp" placeholder="Orbit Toys Pvt Ltd" /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="GSTIN"><input name="gstin" defaultValue={c?.gstin} maxLength={15} className="inp font-mono uppercase" placeholder="27ABCDE1234F1Z5" /></Field>
        <Field label="State"><input name="state" defaultValue={c?.state} className="inp" placeholder="Maharashtra" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Usual order type">
          <select name="defaultOrderType" defaultValue={c?.defaultOrderType ?? "small"} className="inp">
            <option value="small">Small</option><option value="bulk">Bulk</option>
          </select>
        </Field>
        <Field label="Payment terms (days)"><input name="paymentTermsDays" type="number" min={0} max={365} defaultValue={c?.paymentTermsDays ?? 15} className="inp" /></Field>
      </div>
      <Field label="Billing address"><textarea name="billingAddress" rows={2} defaultValue={c?.billingAddress} className="inp" /></Field>
      <Field label="Shipping addresses (one per line)"><textarea name="shippingAddresses" rows={2} defaultValue={c?.shippingAddresses.join("\n")} className="inp" /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Tags (comma separated)"><input name="tags" defaultValue={c?.tags.join(", ")} className="inp" placeholder="bulk buyer" /></Field>
        <Field label="How they found you"><input name="source" defaultValue={c?.source} className="inp" placeholder="Referral" /></Field>
      </div>
      <Field label="Notes"><textarea name="notes" rows={2} defaultValue={c?.notes} className="inp" /></Field>
    </fieldset>
  );
}

function clientBody(f: FormData) {
  return {
    name: str(f.get("name")),
    legalName: str(f.get("legalName")),
    gstin: str(f.get("gstin")).toUpperCase(),
    state: str(f.get("state")),
    defaultOrderType: str(f.get("defaultOrderType")),
    paymentTermsDays: Number(f.get("paymentTermsDays")) || 0,
    billingAddress: str(f.get("billingAddress")),
    shippingAddresses: lines(f.get("shippingAddresses")),
    tags: csv(f.get("tags")),
    source: str(f.get("source")),
    notes: str(f.get("notes")),
  };
}

/** One client: editable profile and the people there. */
function ClientDetailModal({ id, canWrite, onClose, onChanged }: {
  id: string; canWrite: boolean; onClose: () => void; onChanged: () => void;
}) {
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(() => {
    api<ClientDetail>(`/clients/${id}`).then(setClient).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const run = async (p: Promise<unknown>) => {
    setError("");
    try {
      await p;
      load();
      onChanged();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setSaved(false);
    const ok = await run(api(`/clients/${id}`, { method: "PATCH", body: clientBody(new FormData(e.currentTarget)) }));
    setBusy(false);
    setSaved(ok);
  }

  async function addContact(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const ok = await run(api(`/clients/${id}/contacts`, {
      method: "POST",
      body: {
        name: str(f.get("name")), role: str(f.get("role")), phone: str(f.get("phone")),
        whatsappOptIn: f.get("whatsappOptIn") === "on",
        receivesBills: f.get("receivesBills") === "on",
      },
    }));
    if (ok) form.reset();
  }

  return (
    <Modal title={client?.name ?? "Client"} onClose={onClose}>
      {!client ? (
        error ? <ErrorBox text={error} /> : <p className="text-mut">Loading…</p>
      ) : (
        <div className="flex flex-col gap-7">
          <form key={client.id} onSubmit={save} className="flex flex-col gap-4">
            <ClientFields c={client} disabled={!canWrite} />
            {canWrite && (
              <div className="flex items-center gap-3">
                <button className="btn btn-pri flex-1" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
                <button
                  type="button"
                  className={`btn btn-ghost ${client.active ? "!text-urgfg" : ""}`}
                  onClick={() => run(api(`/clients/${id}`, { method: "PATCH", body: { active: !client.active } }))}
                >
                  {client.active ? "Archive" : "Restore"}
                </button>
              </div>
            )}
            {saved && !error && <p className="text-sm text-pri flex items-center gap-1.5"><Icon name="check" size={15} />Saved</p>}
          </form>

          <section>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-[14px]">Contacts</h3>
              <span className="pill !h-5 !px-2 !text-[11px]">{client.contacts.length}</span>
            </div>
            {client.contacts.length === 0 && (
              <p className="text-sm text-mut mt-2">No contacts yet. Add the person who places orders and the one who gets bills.</p>
            )}
            <ul className="mt-2 divide-y divide-line">
              {client.contacts.map((p) => (
                <li key={p.id} className="py-3 flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm">{p.name}{p.role && <span className="text-mut font-normal"> · {p.role}</span>}</div>
                    <div className="text-[13px] text-mut">{p.phone || "No phone"}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <span className={`pill !h-5 !text-[11px] ${p.whatsappOptIn ? "pill-ok" : ""}`}>{p.whatsappOptIn ? "WhatsApp opt-in" : "No WhatsApp opt-in"}</span>
                      {p.receivesUpdates && <span className="pill !h-5 !text-[11px]">Updates</span>}
                      {p.receivesBills && <span className="pill !h-5 !text-[11px]">Bills</span>}
                    </div>
                  </div>
                  {canWrite && (
                    <button
                      aria-label={`Remove ${p.name}`}
                      className="grid place-items-center w-8 h-8 rounded-lg text-mut hover:bg-s2 hover:text-urgfg"
                      onClick={() => { if (confirm(`Remove ${p.name} from ${client.name}?`)) run(api(`/contacts/${p.id}`, { method: "DELETE" })); }}
                    >
                      <Icon name="x" size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {canWrite && (
              <form onSubmit={addContact} className="mt-3 rounded-xl border border-line bg-bg p-4 flex flex-col gap-3">
                <div className="lbl">Add a contact</div>
                <input name="name" required minLength={2} className="inp" placeholder="Name" aria-label="Contact name" />
                <div className="grid grid-cols-2 gap-3">
                  <input name="role" className="inp" placeholder="Role, e.g. owner" aria-label="Role" />
                  <input name="phone" type="tel" className="inp" placeholder="Phone" aria-label="Phone" />
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  <label className="flex items-center gap-2"><input type="checkbox" name="whatsappOptIn" className="accent-pri" />WhatsApp opt-in</label>
                  <label className="flex items-center gap-2"><input type="checkbox" name="receivesBills" className="accent-pri" />Gets bills</label>
                </div>
                <button className="btn btn-sm self-start"><Icon name="plus" size={15} />Add contact</button>
              </form>
            )}
          </section>
          <ErrorBox text={error} />
        </div>
      )}
    </Modal>
  );
}

function Empty({ icon, title, text, action }: { icon: string; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="card p-10 text-center flex flex-col items-center gap-3">
      <span className="grid place-items-center w-14 h-14 rounded-2xl bg-pri/12 text-pri"><Icon name={icon} size={26} /></span>
      <h2 className="font-semibold text-xl">{title}</h2>
      <p className="text-mut max-w-sm">{text}</p>
      {action}
    </div>
  );
}

export default function CrmView() {
  const { session } = useSession();
  const canWrite = session.user.role === "tenant_admin" || session.user.role === "manager";
  const [tab, setTab] = useState<"clients" | "items">("clients");
  const [clients, setClients] = useState<Client[] | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<"client" | "item" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Client[]>("/clients").then(setClients).catch((e) => setError(e.message));
    api<Item[]>("/items").then(setItems).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function submit(e: FormEvent<HTMLFormElement>, path: string, body: unknown) {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      await api(path, { method: "POST", body });
      setAdding(null);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const toggleItem = (i: Item) => {
    setError("");
    api(`/items/${i.id}`, { method: "PATCH", body: { active: !i.active } }).then(load).catch((e) => setError(e.message));
  };

  const needle = q.trim().toLowerCase();
  const shownClients = clients?.filter((c) =>
    !needle || [c.name, c.legalName, c.gstin, ...c.tags].some((v) => v.toLowerCase().includes(needle)));
  const shownItems = items?.filter((i) =>
    !needle || [i.name, i.clientName ?? "", i.hsn, ...i.variants, ...i.aliases].some((v) => v.toLowerCase().includes(needle)));

  const openAdd = (kind: "client" | "item") => { setFormError(""); setAdding(kind); };
  const addButton = canWrite && (
    <button className="btn btn-pri btn-sm" onClick={() => openAdd(tab === "clients" ? "client" : "item")}>
      <Icon name="plus" size={17} />{tab === "clients" ? "Add client" : "Add item"}
    </button>
  );

  return (
    <>
      <PageHeader title="Clients & CRM" sub={clients ? `${clients.filter((c) => c.active).length} active clients · ${items?.filter((i) => i.active).length ?? 0} items` : undefined}>
        {addButton}
      </PageHeader>

      <main className="p-4 sm:p-6 w-full flex flex-col gap-5">
        {error && <div role="alert" className="rounded-xl border border-urg/40 bg-urg/10 px-4 py-3 text-sm text-urgfg">{error}</div>}

        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" className="flex gap-1 p-1 rounded-xl bg-s1 border border-line w-max">
            {(["clients", "items"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setQ(""); }}
                className={`h-9 px-4 rounded-lg text-sm font-semibold ${tab === t ? "bg-s3 text-fg" : "text-mut hover:text-fg"}`}>
                {t === "clients" ? "Clients" : "Item catalog"}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="inp !h-11 sm:!w-72 sm:ml-auto"
            placeholder={tab === "clients" ? "Search name, GSTIN or tag" : "Search item, colour or alias"}
            aria-label="Search"
          />
        </div>

        {tab === "clients" ? (
          clients?.length === 0 ? (
            <Empty icon="users" title="No clients yet" text="Add the businesses you sell to. Orders, parcels and bills will all point at these records."
              action={canWrite && <button className="btn btn-pri mt-2" onClick={() => openAdd("client")}><Icon name="plus" size={17} />Add your first client</button>} />
          ) : (
            <div className="card overflow-x-auto">
              <table className="tbl min-w-[720px]">
                <thead><tr><th>Client</th><th>GSTIN</th><th>Usual order</th><th>Payment terms</th><th>Contacts</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {!shownClients && <tr><td colSpan={7} className="text-mut">Loading…</td></tr>}
                  {shownClients?.length === 0 && <tr><td colSpan={7} className="text-mut">Nothing matches &ldquo;{q}&rdquo;.</td></tr>}
                  {shownClients?.map((c) => (
                    <tr key={c.id} onClick={() => setOpenId(c.id)} className={`cursor-pointer hover:bg-s2/50 ${c.active ? "" : "opacity-55"}`}>
                      <td>
                        <button className="font-semibold text-left hover:text-pri" onClick={(e) => { e.stopPropagation(); setOpenId(c.id); }}>{c.name}</button>
                        {c.tags.length > 0 && <div className="text-[13px] text-mut">{c.tags.join(" · ")}</div>}
                      </td>
                      <td className="font-mono text-[13px]">{c.gstin || <span className="pill pill-att !h-[22px] font-sans">Missing</span>}</td>
                      <td><span className="pill capitalize">{c.defaultOrderType}</span></td>
                      <td className="tabular-nums">{c.paymentTermsDays} days</td>
                      <td className="tabular-nums">{c.contactCount}</td>
                      <td><span className={`pill ${c.active ? "pill-ok" : ""}`}>{c.active ? "Active" : "Archived"}</span></td>
                      <td className="text-right text-mut"><Icon name="chev" size={17} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : items?.length === 0 ? (
          <Empty icon="layers" title="Your catalog is empty" text="Add every model you sell once. Colour is a variant, not part of the name."
            action={canWrite && <button className="btn btn-pri mt-2" onClick={() => openAdd("item")}><Icon name="plus" size={17} />Add your first item</button>} />
        ) : (
          <div className="card overflow-x-auto">
            <table className="tbl min-w-[720px]">
              <thead><tr><th>Item</th><th>Variants</th><th>Also called</th><th>For</th><th>HSN</th><th>Status</th>{canWrite && <th />}</tr></thead>
              <tbody>
                {!shownItems && <tr><td colSpan={7} className="text-mut">Loading…</td></tr>}
                {shownItems?.length === 0 && <tr><td colSpan={7} className="text-mut">Nothing matches &ldquo;{q}&rdquo;.</td></tr>}
                {shownItems?.map((i) => (
                  <tr key={i.id} className={i.active ? "" : "opacity-55"}>
                    <td className="font-semibold">{i.name}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {i.variants.length ? i.variants.map((v) => <span key={v} className="pill pill-pri">{v}</span>) : <span className="text-mut">–</span>}
                      </div>
                    </td>
                    <td className="text-sm text-mut">{i.aliases.join(", ") || "–"}</td>
                    <td className="text-sm">{i.clientName ?? <span className="text-mut">All clients</span>}</td>
                    <td className="font-mono text-[13px]">{i.hsn || "–"}</td>
                    <td><span className={`pill ${i.active ? "pill-ok" : ""}`}>{i.active ? "Active" : "Hidden"}</span></td>
                    {canWrite && (
                      <td className="text-right">
                        <button className="btn btn-ghost btn-sm" onClick={() => toggleItem(i)}>{i.active ? "Hide" : "Show"}</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {adding === "client" && (
        <Modal title="Add a client" onClose={() => setAdding(null)}>
          <form onSubmit={(e) => submit(e, "/clients", clientBody(new FormData(e.currentTarget)))} className="flex flex-col gap-4">
            <ClientFields />
            <ErrorBox text={formError} />
            <button className="btn btn-pri" disabled={busy}>{busy ? "Adding…" : "Add client"}</button>
          </form>
        </Modal>
      )}

      {adding === "item" && (
        <Modal title="Add an item" onClose={() => setAdding(null)}>
          <form
            onSubmit={(e) => {
              const f = new FormData(e.currentTarget);
              submit(e, "/items", {
                name: str(f.get("name")), variants: csv(f.get("variants")), aliases: csv(f.get("aliases")),
                hsn: str(f.get("hsn")), clientId: str(f.get("clientId")),
              });
            }}
            className="flex flex-col gap-4"
          >
            <Field label="Name"><input name="name" required minLength={2} autoFocus className="inp" placeholder="Desk Dragon" /></Field>
            <Field label="Variants (comma separated)"><input name="variants" className="inp" placeholder="Black, White" /></Field>
            <Field label="Also called (comma separated)"><input name="aliases" className="inp" placeholder="Dragon blk, dragon toy" /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="HSN"><input name="hsn" maxLength={12} className="inp font-mono" placeholder="3926" /></Field>
              <Field label="Made for">
                <select name="clientId" className="inp" defaultValue="">
                  <option value="">All clients</option>
                  {clients?.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            </div>
            <ErrorBox text={formError} />
            <button className="btn btn-pri" disabled={busy}>{busy ? "Adding…" : "Add item"}</button>
          </form>
        </Modal>
      )}

      {openId && <ClientDetailModal id={openId} canWrite={canWrite} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  );
}
