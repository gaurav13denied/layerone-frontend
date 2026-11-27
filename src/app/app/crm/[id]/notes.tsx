"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import { Banner, Blank, IconButton, Section, Skeleton, fmtStamp, str } from "../shared";

interface Note {
  id: string; text: string; pinned: boolean; author: string; createdAt: string; editedAt: string | null; canChange: boolean;
}

/** Team-only notes. Nothing here is part of anything shared with the client. */
export function NotesSection({ clientId, canEdit, onChanged }: { clientId: string; canEdit: boolean; onChanged: () => void }) {
  const [rows, setRows] = useState<Note[] | null>(null);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Note[]>(`/clients/${clientId}/notes`).then(setRows).catch((e) => setError(e.message));
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  async function send(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(path, { method, body });
      load();
      onChanged();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (draft.trim() && (await send(`/clients/${clientId}/notes`, "POST", { text: draft.trim() }))) setDraft("");
  }
  async function saveEdit(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const text = str(new FormData(e.currentTarget).get("text"));
    if (text && (await send(`/client-notes/${id}`, "PATCH", { text }))) setEditingId(null);
  }

  return (
    <Section id="notes" title="Notes" count={rows?.length} hint="Team only, never shared">
      {canEdit && (
        <form onSubmit={add} className="px-4 py-3 border-b border-line flex flex-col gap-2">
          <textarea className="inp !py-2" rows={2} maxLength={4000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a note for the team" aria-label="New note" />
          {draft.trim() && <button className="btn btn-sm btn-pri self-end" disabled={busy}>{busy ? "Saving…" : "Add note"}</button>}
        </form>
      )}
      {error && <div className="p-4 pb-1"><Banner text={error} /></div>}
      {!rows ? (
        !error && <Skeleton className="h-16" />
      ) : rows.length === 0 ? (
        <Blank icon="inbox" title="No notes yet" text="Keep what the team should remember about this client here." />
      ) : (
        <ul className="divide-y divide-line max-h-[420px] overflow-y-auto">
          {rows.map((n) => (
            <li key={n.id} className={`px-4 py-2.5 ${n.pinned ? "bg-pri/5" : ""}`}>
              {editingId === n.id ? (
                <form onSubmit={(e) => saveEdit(e, n.id)} className="flex flex-col gap-2">
                  <textarea name="text" required autoFocus rows={3} maxLength={4000} defaultValue={n.text} className="inp !py-2" aria-label="Note text" />
                  <div className="flex justify-end gap-2">
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditingId(null)}>Cancel</button>
                    <button className="btn btn-sm btn-pri" disabled={busy}>Save</button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="text-[13.5px] whitespace-pre-wrap break-words">{n.text}</p>
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[12px] text-mut flex-1 min-w-0">
                      {n.pinned && <span className="pill pill-pri !h-[18px] !text-[10.5px] mr-1.5">Pinned</span>}
                      {n.author} · {fmtStamp(n.createdAt)}{n.editedAt && " · edited"}
                    </span>
                    {n.canChange && (
                      <>
                        <button type="button" className="btn btn-sm btn-ghost !h-7" aria-pressed={n.pinned} onClick={() => send(`/client-notes/${n.id}`, "PATCH", { pinned: !n.pinned })}>
                          {n.pinned ? "Unpin" : "Pin"}
                        </button>
                        <IconButton label="Edit note" icon="gear" onClick={() => setEditingId(n.id)} />
                        <button type="button" aria-label="Delete note" title="Delete note" className="grid place-items-center w-7 h-7 rounded-md text-mut hover:bg-s2 hover:text-urgfg"
                          onClick={() => { if (confirm("Delete this note?")) send(`/client-notes/${n.id}`, "DELETE"); }}>
                          <Icon name="x" size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
