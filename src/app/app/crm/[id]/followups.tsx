"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { ROLE_LABEL, api, type Role } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Banner, Blank, DuePill, ErrorBox, Field, IconButton, Section, Skeleton, fmtStamp, str, type FollowUp } from "../shared";

interface Member { id: string; name: string; role: Role }

export function FollowUpsSection({ clientId, canEdit, today, onChanged }: {
  clientId: string; canEdit: boolean; today: string; onChanged: () => void;
}) {
  const { session } = useSession();
  const [rows, setRows] = useState<FollowUp[] | null>(null);
  const [team, setTeam] = useState<Member[] | null>(null);
  const [editing, setEditing] = useState<FollowUp | "new" | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<FollowUp[]>(`/clients/${clientId}/follow-ups`).then(setRows).catch((e) => setError(e.message));
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  const open = (next: FollowUp | "new") => {
    setFormError("");
    setEditing(next);
    if (!team) api<Member[]>("/crm/team").then(setTeam).catch((e) => setFormError(e.message));
  };
  const refresh = () => { load(); onChanged(); };
  const act = (path: string, method = "POST") => {
    setError("");
    api(path, { method }).then(refresh).catch((e) => setError(e.message));
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFormError("");
    try {
      await api(editing === "new" ? `/clients/${clientId}/follow-ups` : `/follow-ups/${editing.id}`, {
        method: editing === "new" ? "POST" : "PATCH",
        body: { title: str(f.get("title")), ownerId: str(f.get("ownerId")), dueDate: str(f.get("dueDate")) },
      });
      setEditing(null);
      refresh();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const todo = rows?.filter((f) => !f.done) ?? [];
  const done = rows?.filter((f) => f.done) ?? [];
  const current = editing && editing !== "new" ? editing : null;
  // a task keeps its owner in the list even if that person has since been switched off
  const choices = team && current && !team.some((m) => m.id === current.ownerId)
    ? [...team, { id: current.ownerId, name: current.ownerName, role: null }]
    : team;

  const row = (f: FollowUp) => (
    <li key={f.id} className="px-4 py-2.5 flex items-start gap-2.5">
      {f.done ? (
        <span className="grid place-items-center w-5 h-5 mt-0.5 rounded-md bg-ok/15 text-okfg flex-none"><Icon name="check" size={13} /></span>
      ) : (
        <button type="button" disabled={!f.canComplete} onClick={() => act(`/follow-ups/${f.id}/done`)}
          aria-label={`Mark "${f.title}" done`} title={f.canComplete ? "Mark done" : "Only the owner of this task or a manager can mark it done"}
          className="group grid place-items-center w-5 h-5 mt-0.5 rounded-md border border-line flex-none hover:border-ok disabled:opacity-40 disabled:cursor-default">
          <Icon name="check" size={13} className="opacity-0 group-enabled:group-hover:opacity-100 text-okfg" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <div className={`text-[13.5px] break-words ${f.done ? "text-mut line-through" : "font-medium"}`}>{f.title}</div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[12px] text-mut">
          {!f.done && <DuePill f={f} today={today} />}
          <span>{f.done ? `Done by ${f.doneBy} · ${fmtStamp(f.doneAt!)}` : f.ownerName}</span>
        </div>
      </div>
      {canEdit && (
        <>
          {f.done
            ? <button className="btn btn-sm btn-ghost" onClick={() => act(`/follow-ups/${f.id}/reopen`)}>Reopen</button>
            : <IconButton label={`Edit "${f.title}"`} icon="gear" onClick={() => open(f)} />}
          <IconButton label={`Delete "${f.title}"`} icon="x" danger onClick={() => { if (confirm(`Delete the follow-up "${f.title}"?`)) act(`/follow-ups/${f.id}`, "DELETE"); }} />
        </>
      )}
    </li>
  );

  return (
    <Section id="follow-ups" title="Follow-ups" count={todo.length}
      actions={canEdit && <button className="btn btn-sm btn-ghost" onClick={() => open("new")}><Icon name="plus" size={14} />Add</button>}>
      {error && <div className="p-4 pb-0"><Banner text={error} /></div>}
      {!rows ? (
        !error && <Skeleton className="h-16" />
      ) : (
        <>
          {todo.length === 0 && (
            <Blank icon="clock" title="Nothing to follow up"
              text={canEdit ? "Add a task with an owner and a due date. A notification appears on the day." : "The owner or a manager can add tasks and assign them."} />
          )}
          {todo.length > 0 && <ul className="divide-y divide-line">{todo.map(row)}</ul>}
          {done.length > 0 && (
            <div className="border-t border-line">
              <button className="w-full flex items-center gap-1.5 px-4 py-2 text-[12.5px] text-mut hover:text-fg" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
                <Icon name="chev" size={13} className={showDone ? "rotate-90" : ""} />Done ({done.length})
              </button>
              {showDone && <ul className="divide-y divide-line border-t border-line">{done.map(row)}</ul>}
            </div>
          )}
        </>
      )}
      {editing && (
        <Modal title={current ? "Edit follow-up" : "Add a follow-up"} onClose={() => setEditing(null)}>
          {!choices ? (
            formError ? <ErrorBox text={formError} /> : <p className="text-mut">Loading the team…</p>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={submit}>
              <Field label="What needs doing"><input name="title" required minLength={2} maxLength={200} autoFocus defaultValue={current?.title} className="inp" placeholder="Ask about the next order" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Owner">
                  <select name="ownerId" required className="inp" defaultValue={current?.ownerId ?? session.user.id}>
                    {choices.map((m) => <option key={m.id} value={m.id}>{m.name}{m.role ? ` · ${ROLE_LABEL[m.role]}` : ""}</option>)}
                  </select>
                </Field>
                <Field label="Due date"><input name="dueDate" type="date" required defaultValue={current?.dueDate ?? today} className="inp" /></Field>
              </div>
              <ErrorBox text={formError} />
              <button className="btn btn-pri" disabled={busy}>{busy ? "Saving…" : current ? "Save follow-up" : "Add follow-up"}</button>
            </form>
          )}
        </Modal>
      )}
    </Section>
  );
}
