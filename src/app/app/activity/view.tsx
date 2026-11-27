"use client";

import { Fragment, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { ROLE_LABEL, api, type Role } from "@/lib/api";
import { useSession } from "@/lib/session";

/* ---------- API shape (backend/src/audit) ---------- */

interface Entry {
  id: string; at: string; userId: string | null; userName: string; userRole: Role; platformSupport: boolean;
  area: string; areaLabel: string; summary: string; recordId: string; changes: { field: string; value?: string }[];
}
interface Data {
  total: number; page: number; limit: number; pages: number; lastSevenDays: number; retentionDays: number;
  filters: { areas: { key: string; label: string }[]; users: { id: string; name: string }[] };
  entries: Entry[];
}

const NO_FILTERS = { userId: "", area: "", from: "", to: "" };

/** "paymentTermsDays" -> "payment terms days" */
const fieldLabel = (f: string) => f.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function Stat({ icon, label, value, hint }: { icon: string; label: string; value: string; hint: string }) {
  return (
    <div className="card p-4 flex flex-col gap-2.5 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className="chip"><Icon name={icon} size={16} /></span>
        <span className="text-[13px] font-medium text-mut truncate">{label}</span>
      </div>
      <div className="text-[26px] font-semibold leading-none tracking-tight tabular-nums truncate">{value}</div>
      <div className="text-[12px] text-mut truncate">{hint}</div>
    </div>
  );
}

export default function ActivityView() {
  const { session } = useSession();
  const allowed = session.user.role === "tenant_admin";

  const [filters, setFilters] = useState(NO_FILTERS);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data: Data } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);

  // search a moment after typing stops
  useEffect(() => {
    const t = setTimeout(() => {
      const next = typed.trim();
      if (next !== q) { setQ(next); setPage(1); }
    }, 300);
    return () => clearTimeout(t);
  }, [typed, q]);

  const params = new URLSearchParams({ page: String(page), limit: "50" });
  for (const [k, v] of Object.entries({ ...filters, q })) if (v) params.set(k, v);
  const key = `/audit?${params.toString()}`;

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    api<Data>(key)
      .then((data) => { if (live) { setResult({ key, data }); setFailure(null); } })
      .catch((e) => live && setFailure({ key, message: (e as Error).message }));
    return () => { live = false; };
  }, [allowed, key, attempt]);

  if (!allowed) {
    return (
      <>
        <PageHeader title="Activity log" />
        <main className="p-4 sm:p-6 w-full">
          <div className="card px-6 py-12 text-center max-w-xl mx-auto">
            <span className="grid place-items-center w-11 h-11 rounded-xl bg-s2 text-mut mx-auto mb-3"><Icon name="shield" size={20} /></span>
            <h2 className="font-semibold">The activity log is for the farm owner</h2>
            <p className="text-[13.5px] text-mut mt-1">Ask your farm&rsquo;s admin if you need to know who changed something.</p>
          </div>
        </main>
      </>
    );
  }

  // the last answer stays on screen (dimmed) while the next one loads
  const data = result?.data ?? null;
  const error = failure?.key === key ? failure.message : "";
  const loading = result?.key !== key && !error;
  const filtered = !!(filters.userId || filters.area || filters.from || filters.to || q);
  const set = (patch: Partial<typeof NO_FILTERS>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const clear = () => { setFilters(NO_FILTERS); setTyped(""); setQ(""); setPage(1); };

  return (
    <>
      <PageHeader title="Activity log" sub="Every change your team made, newest first" />
      <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
        {data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat icon="clock" label="Last 7 days" value={data.lastSevenDays.toLocaleString("en-IN")} hint="changes recorded" />
            <Stat icon="inbox" label={filtered ? "Matching" : "All changes"} value={data.total.toLocaleString("en-IN")} hint={filtered ? "with these filters" : "in the log"} />
            <Stat icon="users" label="People" value={String(data.filters.users.length)} hint="have made changes" />
            <Stat icon="shield" label="Kept for" value={`${data.retentionDays} days`} hint="older entries are removed" />
          </div>
        )}

        <div className="card px-4 py-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 flex-1 min-w-[200px]">
            <span className="lbl">Search</span>
            <input className="inp" value={typed} maxLength={80} onChange={(e) => setTyped(e.target.value)} placeholder="Order, client, person…" />
          </label>
          <label className="flex flex-col gap-1 w-[170px]">
            <span className="lbl">Person</span>
            <select className="inp" value={filters.userId} onChange={(e) => set({ userId: e.target.value })}>
              <option value="">Everyone</option>
              {data?.filters.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 w-[170px]">
            <span className="lbl">Area</span>
            <select className="inp" value={filters.area} onChange={(e) => set({ area: e.target.value })}>
              <option value="">All areas</option>
              {data?.filters.areas.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
              <option value="support">Done by LayerOne support</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 w-[150px]">
            <span className="lbl">From</span>
            <input type="date" className="inp" value={filters.from} max={filters.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 w-[150px]">
            <span className="lbl">To</span>
            <input type="date" className="inp" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </label>
          {filtered && <button className="btn btn-ghost" onClick={clear}><Icon name="x" size={15} />Clear</button>}
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg flex items-center gap-3">
            <span className="flex-1">{error}</span>
            <button className="font-medium hover:underline" onClick={() => { setFailure(null); setAttempt((n) => n + 1); }}>Try again</button>
          </div>
        )}

        {!data ? (
          !error && <div className="card h-72 bg-s2 animate-pulse" aria-busy="true" aria-label="Loading the activity log" />
        ) : data.entries.length === 0 ? (
          <div className="card px-6 py-12 text-center">
            <span className="grid place-items-center w-11 h-11 rounded-xl bg-pri/10 text-pri mx-auto mb-3"><Icon name="clock" size={20} /></span>
            <h2 className="font-semibold">{filtered ? "No changes match these filters" : "Nothing recorded yet"}</h2>
            <p className="text-[13.5px] text-mut mt-1 max-w-md mx-auto">
              {filtered ? "Widen the dates or clear the search." : "From now on, each change a person makes is listed here with who made it and when."}
            </p>
            {filtered && <button className="btn btn-pri mt-4" onClick={clear}>Clear filters</button>}
          </div>
        ) : (
          <section className={`card overflow-hidden ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <div className="overflow-x-auto">
              <table className="tbl min-w-[720px]">
                <thead><tr><th>Time</th><th>Person</th><th>Area</th><th className="w-full">Change</th></tr></thead>
                <tbody>
                  {data.entries.map((e, i) => {
                    const day = dayOf(e.at);
                    return (
                      <Fragment key={e.id}>
                        {(i === 0 || dayOf(data.entries[i - 1].at) !== day) && (
                          <tr><td colSpan={4} className="lbl !py-1.5 bg-s2">{day}</td></tr>
                        )}
                        <tr>
                          <td className="whitespace-nowrap tabular-nums text-mut align-top">{timeOf(e.at)}</td>
                          <td className="whitespace-nowrap align-top">
                            {e.platformSupport ? <span className="pill pill-info"><Icon name="shield" size={12} />Platform support</span> : (
                              <>
                                <div className="font-medium">{e.userName}</div>
                                <div className="text-[12px] text-dim">{ROLE_LABEL[e.userRole] ?? e.userRole}</div>
                              </>
                            )}
                          </td>
                          <td className="align-top"><span className="pill">{e.areaLabel}</span></td>
                          <td className="align-top">
                            <div>{e.summary}</div>
                            {e.changes.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {e.changes.map((c) => (
                                  <span key={c.field} className="text-[12px] text-mut bg-s2 border border-line rounded-md px-1.5 py-px max-w-[360px] truncate" title={c.value ? `${fieldLabel(c.field)}: ${c.value}` : `${fieldLabel(c.field)} was sent; its content is not kept`}>
                                    {fieldLabel(c.field)}{c.value ? <>: <span className="text-fg">{c.value}</span></> : null}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 border-t border-line text-[13px]">
              <span className="text-mut tabular-nums flex-1">
                {(data.page - 1) * data.limit + 1}–{(data.page - 1) * data.limit + data.entries.length} of {data.total.toLocaleString("en-IN")}
              </span>
              <button className="btn btn-ghost btn-sm" disabled={loading || page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</button>
              <span className="tabular-nums text-mut">Page {data.page} of {data.pages}</span>
              <button className="btn btn-ghost btn-sm" disabled={loading || page >= data.pages} onClick={() => setPage((p) => p + 1)}>Older</button>
            </div>
          </section>
        )}
        <p className="text-[12.5px] text-dim">
          Only successful changes are listed. Passwords, keys, sign-in codes, messages and files are never copied into the log; for private fields only the field&rsquo;s name is kept.
        </p>
      </main>
    </>
  );
}
