"use client";

import Link from "next/link";
import { useEffect } from "react";
import type { Level } from "@/lib/api";
import { Icon } from "./icons";

export interface Notice {
  id: string;
  area: string;
  areaLabel: string;
  level: Level;
  title: string;
  detail: string;
  /** The record it is about: its kind and id. */
  recordType?: string;
  recordId?: string;
  /** The screen a tap opens, with the record id as a query string. */
  href?: string;
  createdAt: string;
}

const RANK: Record<Level, number> = { urgent: 0, attention: 1, info: 2 };

function ago(iso: string) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 6e4));
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

/**
 * Slides in from the right. Grouped by area, most urgent group first.
 * Tapping a notification opens the page and record it refers to. Any level
 * can be snoozed; only Info can be dismissed (the rest clear themselves when
 * their cause is fixed).
 */
export function NotificationPanel({ items, onClose, onSnooze, onDismiss }: {
  items: Notice[];
  onClose: () => void;
  onSnooze: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const groups = new Map<string, Notice[]>();
  for (const n of items) groups.set(n.area, [...(groups.get(n.area) ?? []), n]);
  const ordered = [...groups.values()].sort(
    (a, b) => Math.min(...a.map((n) => RANK[n.level])) - Math.min(...b.map((n) => RANK[n.level])),
  );

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/55 fade" onClick={onClose} />
      <aside role="dialog" aria-label="Notifications" className="slide-l absolute inset-y-0 right-0 w-full sm:w-[420px] flex flex-col bg-bg border-l border-line">
        <div className="flex items-center gap-3 px-5 h-[52px] border-b border-line flex-none">
          <h2 className="font-semibold text-lg flex-1">
            Needs attention <span className="text-mut font-medium tabular-nums">· {items.length}</span>
          </h2>
          <button onClick={onClose} aria-label="Minimise notifications" title="Minimise" className="grid place-items-center w-9 h-9 rounded-lg text-mut hover:bg-s2 hover:text-fg">
            <Icon name="minimize" size={19} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-6">
          {!items.length && (
            <div className="m-auto text-center text-mut flex flex-col items-center gap-3 py-16">
              <span className="grid place-items-center w-12 h-12 rounded-full bg-pri/15 text-pri"><Icon name="check" size={24} /></span>
              <div><b className="text-fg">All clear.</b><br />Nothing needs you right now.</div>
            </div>
          )}
          {ordered.map((group) => (
            <section key={group[0].area}>
              <div className="flex items-center gap-2 px-1">
                <span className="lbl">{group[0].areaLabel}</span>
                <span className="pill !h-5 !px-2 !text-[11px]">{group.length}</span>
              </div>
              <ul className="flex flex-col gap-2 mt-2">
                {group.map((n) => (
                  <li key={n.id} className="group/n rounded-xl border border-line bg-s1 p-3.5 flex gap-3 hover:border-pri/50 transition-colors">
                    <span className={`dot dot-${n.level} mt-1.5`} />
                    <div className="min-w-0 flex-1">
                      <Link href={n.href || "/app"} onClick={onClose} className="block rounded-md -m-1 p-1 hover:bg-s2/60 focus-visible:outline-2 focus-visible:outline-pri">
                        <span className="flex items-start gap-2">
                          <span className="font-semibold text-[14px] leading-snug flex-1">{n.title}</span>
                          <span className="text-dim group-hover/n:text-pri mt-0.5 flex-none"><Icon name="chev" size={14} /></span>
                        </span>
                        {n.detail && <span className="block text-[13px] text-mut mt-0.5">{n.detail}</span>}
                      </Link>
                      <div className="flex items-center gap-3 mt-2.5 text-xs">
                        <span className="text-dim">{ago(n.createdAt)}</span>
                        <button onClick={() => onSnooze(n.id)} className="ml-auto inline-flex items-center gap-1.5 font-semibold text-mut hover:text-fg">
                          <Icon name="clock" size={14} />Snooze 4h
                        </button>
                        {n.level === "info" && (
                          <button onClick={() => onDismiss(n.id)} className="font-semibold text-mut hover:text-fg">Dismiss</button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </aside>
    </div>
  );
}
