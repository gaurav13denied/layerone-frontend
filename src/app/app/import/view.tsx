"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { api, apiFetch, downloadFile } from "@/lib/api";
import { useSession } from "@/lib/session";
import { PreviewStep, ResultStep, type Preview, type Result } from "./steps";

/* ---------- API shape (backend/src/importer) ---------- */

interface Kind {
  key: "clients" | "items" | "orders"; label: string; about: string; available: boolean;
  columns: { label: string; required: boolean; note: string; example: string }[];
}
interface Index { maxRows: number; maxBytes: number; kinds: Kind[] }

const ICON: Record<Kind["key"], string> = { clients: "users", items: "layers", orders: "orders" };
const DONE_LINK: Record<Kind["key"], { href: string; label: string }> = {
  clients: { href: "/app/crm", label: "Open Clients" },
  items: { href: "/app/crm", label: "Open the item catalog" },
  orders: { href: "/app/orders", label: "Open Orders" },
};

export default function ImportView() {
  const { session } = useSession();
  const role = session.user.role;
  const allowed = role === "tenant_admin" || role === "manager";

  const [index, setIndex] = useState<Index | null>(null);
  const [kindKey, setKindKey] = useState<Kind["key"]>("clients");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [duplicates, setDuplicates] = useState<"skip" | "update">("skip");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<"" | "reading" | "importing">("");
  const [error, setError] = useState("");
  /** Bumped to empty the file box. */
  const [inputKey, setInputKey] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    api<Index>("/import").then(setIndex).catch((e) => setError(e.message));
  }, [allowed]);

  if (!allowed) {
    return (
      <>
        <PageHeader title="Import" />
        <main className="p-4 sm:p-6 w-full">
          <div className="card px-6 py-12 text-center max-w-xl mx-auto">
            <span className="grid place-items-center w-11 h-11 rounded-xl bg-s2 text-mut mx-auto mb-3"><Icon name="shield" size={20} /></span>
            <h2 className="font-semibold">Importing is for the owner and managers</h2>
            <p className="text-[13.5px] text-mut mt-1">They are the people who can add clients, items and orders.</p>
          </div>
        </main>
      </>
    );
  }

  const kind = index?.kinds.find((k) => k.key === kindKey) ?? null;
  const step = result ? 4 : preview ? 3 : 2;

  const reset = () => { setFile(null); setPreview(null); setResult(null); setError(""); setDuplicates("skip"); setInputKey((n) => n + 1); };
  const pick = (k: Kind["key"]) => { if (k !== kindKey) { setKindKey(k); reset(); } };

  const send = async <T,>(action: "preview" | "commit", chosen: File): Promise<T> => {
    const body = new FormData();
    if (action === "commit") body.append("duplicates", duplicates);
    body.append("file", chosen);
    return (await apiFetch(`/import/${kindKey}/${action}`, { method: "POST", body })).json() as Promise<T>;
  };
  const choose = async (chosen: File | null) => {
    setFile(chosen);
    setPreview(null);
    setResult(null);
    setError("");
    if (!chosen || !index) return;
    if (chosen.size > index.maxBytes) { setError("An import file can be at most 2 MB. Split it into smaller files."); return; }
    setBusy("reading");
    try {
      setPreview(await send<Preview>("preview", chosen));
    } catch (e) {
      setError((e as Error).message);
      setInputKey((n) => n + 1);
    } finally {
      setBusy("");
    }
  };
  const commit = async () => {
    if (!file) return;
    setBusy("importing");
    setError("");
    try {
      setResult(await send<Result>("commit", file));
    } catch (e) {
      // sending the same file again is safe: what was already added is recognised
      setError(`${(e as Error).message}. It is safe to import the same file again: records already added are not added twice.`);
    } finally {
      setBusy("");
    }
  };
  const template = (format: "xlsx" | "csv") => {
    setError("");
    downloadFile(`/import/${kindKey}/template?format=${format}`, `layerone-${kindKey}-template.${format}`).catch((e) => setError(e.message));
  };

  return (
    <>
      <PageHeader title="Import" sub="Bring clients, items and open orders in from Excel">
        {(preview || result) && <button className="btn btn-ghost btn-sm" onClick={reset} disabled={!!busy}><Icon name="plus" size={15} />New file</button>}
      </PageHeader>
      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        {error && <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg">{error}</div>}

        {!index ? (
          !error && <div className="grid sm:grid-cols-3 gap-3 animate-pulse" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="card h-28 bg-s2" />)}</div>
        ) : (
          <>
            {/* 1. what */}
            <div className="grid sm:grid-cols-3 gap-3" role="radiogroup" aria-label="What to import">
              {index.kinds.map((k, i) => (
                <button key={k.key} type="button" role="radio" aria-checked={kindKey === k.key} disabled={!k.available || !!busy} onClick={() => pick(k.key)}
                  className={`card p-4 text-left flex gap-3 items-start disabled:opacity-60 ${kindKey === k.key ? "!border-pri bg-pri/5" : "hover:bg-s2"}`}>
                  <span className="chip"><Icon name={ICON[k.key]} size={16} /></span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{i + 1}. {k.label}</span>
                      {!k.available && <span className="pill">Not on your plan</span>}
                    </span>
                    <span className="block text-[12.5px] text-mut mt-1">{k.about}</span>
                  </span>
                </button>
              ))}
            </div>

            {kind && kind.available && step === 2 && (
              <div className="grid lg:grid-cols-2 gap-4 items-start">
                <section className="card p-5 flex flex-col gap-3">
                  <h2 className="font-semibold text-[14px]">Get the template</h2>
                  <p className="text-[13px] text-mut">Fill it in Excel, or give your own sheet the same headings. Columns are matched by their heading, so the order does not matter.</p>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-pri" onClick={() => template("xlsx")}><Icon name="arrow" size={15} className="rotate-90" />Excel template</button>
                    <button className="btn btn-ghost" onClick={() => template("csv")}><Icon name="arrow" size={15} className="rotate-90" />CSV template</button>
                  </div>
                  <details className="group text-[13px]">
                    <summary className="cursor-pointer font-medium flex items-center gap-2 list-none">
                      <Icon name="chev" size={14} className="transition-transform group-open:rotate-90 text-mut" />What goes in each column
                    </summary>
                    <div className="overflow-x-auto mt-2 border border-line rounded-lg">
                      <table className="tbl">
                        <thead><tr><th>Column</th><th>What to enter</th></tr></thead>
                        <tbody>
                          {kind.columns.map((c) => (
                            <tr key={c.label}>
                              <td className="whitespace-nowrap font-medium align-top">{c.label}{c.required && <span className="pill pill-pri ml-2">Required</span>}</td>
                              <td className="text-mut">{c.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </section>

                <section className="card p-5 flex flex-col gap-3">
                  <h2 className="font-semibold text-[14px]">Upload your file</h2>
                  <p className="text-[13px] text-mut">.xlsx or .csv, up to {index.maxRows.toLocaleString("en-IN")} rows and 2 MB. You see every row checked before anything is saved.</p>
                  <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy) void choose(e.dataTransfer.files[0] ?? null); }}
                    className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line bg-s2 px-4 py-8 text-center cursor-pointer hover:border-pri">
                    <span className="chip"><Icon name="inbox" size={16} /></span>
                    <span className="font-medium text-[13.5px]">{busy === "reading" ? `Checking ${file?.name ?? "the file"}…` : "Choose a file or drop it here"}</span>
                    <input key={inputKey} type="file" accept=".xlsx,.csv" className="sr-only" disabled={!!busy} onChange={(e) => void choose(e.target.files?.[0] ?? null)} />
                  </label>
                  {kind.key === "orders" && (
                    <p className="text-[12.5px] text-mut">Import clients and items first. Enter the quantity still to be supplied: pieces already printed or shipped are not imported. Record printed stock on the order afterwards.</p>
                  )}
                </section>
              </div>
            )}

            {kind && step === 3 && preview && file && (
              <PreviewStep preview={preview} fileName={file.name} duplicates={duplicates} onDuplicates={setDuplicates} importing={busy === "importing"} onImport={() => void commit()} onCancel={reset} />
            )}

            {kind && step === 4 && result && (
              <ResultStep result={result} onAgain={reset}>
                <Link className="btn btn-pri" href={DONE_LINK[kind.key].href}>{DONE_LINK[kind.key].label}</Link>
              </ResultStep>
            )}
          </>
        )}
      </main>
    </>
  );
}
