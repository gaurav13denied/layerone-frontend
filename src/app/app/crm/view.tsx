"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { ClientFields, DuePill, ErrorBox, Field, clientBody, csv, str, type Client, type MyFollowUps } from "./shared";

interface Item {
  id: string; name: string; variants: string[]; aliases: string[];
  clientId: string | null; clientName: string | null; hsn: string; active: boolean;
}

/** Follow-ups assigned to me that are due today or overdue. */
function MyDue({ data, onDone }: { data: MyFollowUps; onDone: (id: string) => void }) {
  const later = data.upcoming ? `${data.upcoming} more coming up` : "";
  return (
    <section aria-label="My follow-ups due" className="card">
      <div className={`flex flex-wrap items-center gap-2 px-4 py-2.5 ${data.due.length ? "border-b border-line" : ""}`}>
        <span className="chip !w-7 !h-7"><Icon name="clock" size={15} /></span>
        <h2 className="font-semibold text-[14px]">My follow-ups due</h2>
        {data.due.length > 0 && <span className="pill pill-att !h-5 !text-[11px] tabular-nums">{data.due.length}</span>}
        <span className="text-[12.5px] text-mut">{data.due.length ? later : ["Nothing due today", later].filter(Boolean).join(" · ")}</span>
      </div>
      {data.due.length > 0 && (
        <ul className="divide-y divide-line max-h-64 overflow-y-auto">
          {data.due.map((f) => (
            <li key={f.id} className="px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link href={`/app/crm/${f.clientId}`} className="font-semibold text-[13.5px] hover:text-pri">{f.client}</Link>
              <span className="text-[13.5px] min-w-0 flex-1 basis-48 break-words">{f.title}</span>
              <DuePill f={f} today={data.today} />
              <button className="btn btn-sm btn-ghost" onClick={() => onDone(f.id)}><Icon name="check" size={14} />Done</button>
            </li>
          ))}
        </ul>
      )}
    </section>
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
  const router = useRouter();
  const canWrite = session.user.role === "tenant_admin" || session.user.role === "manager";
  const [tab, setTab] = useState<"clients" | "items">("clients");
  const [clients, setClients] = useState<Client[] | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<"client" | "item" | null>(null);
  const [mine, setMine] = useState<MyFollowUps | null>(null);
  const openClient = (id: string) => router.push(`/app/crm/${id}`);

  const load = useCallback(() => {
    api<Client[]>("/clients").then(setClients).catch((e) => setError(e.message));
    api<Item[]>("/items").then(setItems).catch((e) => setError(e.message));
    api<MyFollowUps>("/follow-ups/mine").then(setMine).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  // older links pointed at /app/crm?client=ID: send them to the client's own page
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("client");
    if (id) router.replace(`/app/crm/${encodeURIComponent(id)}`);
  }, [router]);

  const markDone = (id: string) => {
    setError("");
    api(`/follow-ups/${id}/done`, { method: "POST" }).then(load).catch((e) => setError(e.message));
  };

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

        {mine && (clients?.length ?? 0) > 0 && <MyDue data={mine} onDone={markDone} />}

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
                    <tr key={c.id} onClick={() => openClient(c.id)} className={`cursor-pointer hover:bg-s2/50 ${c.active ? "" : "opacity-55"}`}>
                      <td>
                        <Link href={`/app/crm/${c.id}`} className="font-semibold hover:text-pri" onClick={(e) => e.stopPropagation()}>{c.name}</Link>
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
    </>
  );
}
