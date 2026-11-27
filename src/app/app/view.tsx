"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { NotificationPanel, type Notice } from "@/components/notification-panel";
import { PageHeader } from "@/components/page-header";
import { api, inr, MODULE_NAV, ROLE_LABEL, type Level } from "@/lib/api";
import { useSession } from "@/lib/session";

interface Tile { key: string; name: string; value: string | number; label: string; level: Level | null }
interface Day { day: string; planned: number; printed: number; today: boolean; future: boolean }
interface Printer { id: string; name: string; model: string; location: string; state: string; percent: number; job: string; minutesLeft: number }
interface Order {
  id: string; ref: string; client: string; type: string; dueAt: string; status: string; risk: Level | null;
  ordered: number; printed: number; sent: number; delivered: number; billed: number; paid: number;
}
interface Dashboard {
  hasData: boolean;
  /** Setup checklist, from real records. */
  setup: { printers: boolean; clients: boolean; items: boolean; team: boolean; firstOrder: boolean };
  counts: Record<Level, number>;
  tiles: Tile[];
  notifications: Notice[];
  teamSize: number;
  production: Day[];
  printedToday: number;
  planPublished: boolean;
  printers: Printer[];
  orders: Order[];
  /** Across every open order, not only the ones listed. */
  orderTotals: { open: number; atRisk: number; pieces: number } | null;
  money: { owed: number; overdue: number; billedThisMonth: number; receivedThisMonth: number } | null;
}

const PANEL_KEY = "layerone.panelOpen";

const STATES: { key: string; label: string; color: string }[] = [
  { key: "printing", label: "Printing", color: "var(--pri)" },
  { key: "harvest", label: "Ready to harvest", color: "var(--att)" },
  { key: "failed", label: "Failed", color: "var(--urg)" },
  { key: "paused", label: "Paused", color: "var(--info)" },
  { key: "idle", label: "Idle", color: "var(--dim)" },
  { key: "offline", label: "Offline", color: "var(--s3)" },
];
const stateOf = (k: string) => STATES.find((s) => s.key === k) ?? STATES[4];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const left = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`);
/** Whole days from today to a "YYYY-MM-DD" due date, by the calendar on this device. */
function dueIn(ymd: string) {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.parse(`${ymd.slice(0, 10)}T00:00:00Z`) - today) / 864e5);
}
const pcs = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "piece" : "pieces"}`;

/* ---------- small building blocks ---------- */

function Card({ title, sub, action, children, className = "" }: {
  title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`card flex flex-col min-w-0 ${className}`}>
      <div className="flex items-start gap-3 px-5 pt-4 pb-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-[14px] font-semibold tracking-tight">{title}</h2>
          {sub && <p className="text-[12.5px] text-mut mt-0.5">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** What a card shows when its area is switched on but has nothing yet. */
function Empty({ icon, title, text, href, cta }: { icon: string; title: string; text: string; href?: string; cta?: string }) {
  return (
    <div className="flex-1 grid place-items-center px-5 pb-6 pt-2">
      <div className="text-center max-w-[280px] flex flex-col items-center gap-2">
        <span className="grid place-items-center w-10 h-10 rounded-lg bg-s2 text-mut"><Icon name={icon} size={18} /></span>
        <div className="text-[13.5px] font-semibold">{title}</div>
        <p className="text-[12.5px] text-mut">{text}</p>
        {href && cta && <Link href={href} className="btn btn-sm btn-ghost mt-1">{cta}<Icon name="arrow" size={13} /></Link>}
      </div>
    </div>
  );
}

const MoreLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-pri hover:underline whitespace-nowrap">
    {children}<Icon name="chev" size={13} />
  </Link>
);

/** Smooth line through points (Catmull-Rom converted to cubic Béziers). */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function Sparkline({ values, color = "var(--pri)" }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1), min = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 26 - ((v - min) / (max - min || 1)) * 22] as [number, number]);
  const line = smooth(pts);
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="w-full h-9" aria-hidden="true">
      <path d={`${line} L100,30 L0,30 Z`} fill={color} opacity=".1" />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  );
}

function Ring({ percent, color, size = 44, children }: { percent: number; color: string; size?: number; children?: React.ReactNode }) {
  const r = 18, c = 2 * Math.PI * r;
  return (
    <span className="relative grid place-items-center flex-none" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--s3)" strokeWidth="4" />
        <circle cx="22" cy="22" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={`${(Math.min(100, percent) / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />
      </svg>
      <span className="relative text-[10.5px] font-semibold tabular-nums">{children}</span>
    </span>
  );
}

/* ---------- KPI strip ---------- */

function Kpi({ icon, label, value, hint, tone = "pri", children }: {
  icon: string; label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "pri" | "ok" | "att" | "urg"; children?: React.ReactNode;
}) {
  const chip = { pri: "bg-pri/10 text-pri", ok: "bg-ok/12 text-okfg", att: "bg-att/15 text-attfg", urg: "bg-urg/12 text-urgfg" }[tone];
  return (
    <div className="card p-5 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className={`grid place-items-center w-8 h-8 rounded-lg ${chip}`}><Icon name={icon} size={16} /></span>
        <span className="text-[13px] font-medium text-mut">{label}</span>
      </div>
      <div className="flex items-end gap-2">
        <span className="text-[28px] font-semibold leading-none tracking-tight tabular-nums">{value}</span>
        {hint && <span className="text-[12.5px] text-mut pb-0.5">{hint}</span>}
      </div>
      <div className="mt-auto">{children}</div>
    </div>
  );
}

/* ---------- production chart ---------- */

function ProductionChart({ days, planPublished, canPlan }: { days: Day[]; planPublished: boolean; canPlan: boolean }) {
  const W = 700, H = 220, top = 16, bottom = 8;
  const max = Math.max(...days.map((d) => Math.max(d.planned, d.printed)), 1) * 1.12;
  const x = (i: number) => (i + 0.5) * (W / days.length);
  const y = (v: number) => top + (1 - v / max) * (H - top - bottom);
  const done = days.filter((d) => !d.future);
  const printedLine = smooth(done.map((d, i) => [x(i), y(d.printed)]));
  const plannedLine = smooth(days.map((d, i) => [x(i), y(d.planned)]));
  const planned = days.reduce((s, d) => s + d.planned, 0);
  const printed = days.reduce((s, d) => s + d.printed, 0);
  const toDate = done.reduce((s, d) => s + d.planned, 0);
  const pace = toDate ? `${Math.round((printed / toDate) * 100)}%` : "–";
  const nothing = planned === 0 && printed === 0;
  const ticks = [0.25, 0.5, 0.75, 1].map((t) => Math.round((max / 1.12) * t));

  return (
    <Card
      title="Production"
      sub={planPublished ? "Pieces printed against this week's plan" : "Pieces printed this week · no plan is published"}
      action={
        <div className="flex items-center gap-4 text-[12px] text-mut">
          <span className="flex items-center gap-1.5"><i className="w-3 h-[3px] rounded bg-pri" />Printed</span>
          <span className="flex items-center gap-1.5"><i className="w-3 border-t-2 border-dashed border-dim" />Planned</span>
        </div>
      }
      className="h-full"
    >
      <div className="grid grid-cols-3 gap-px bg-line border-y border-line">
        {[
          ["Printed this week", printed.toLocaleString("en-IN"), `of ${planned.toLocaleString("en-IN")} planned`],
          ["On pace", pace, toDate ? "of plan up to today" : "nothing planned up to today"],
          ["Left to print", Math.max(0, planned - printed).toLocaleString("en-IN"), "pieces of this week's plan"],
        ].map(([l, v, s]) => (
          <div key={l} className="bg-s1 px-5 py-3">
            <div className="text-[12px] text-mut">{l}</div>
            <div className="text-lg font-semibold tabular-nums leading-tight mt-0.5">{v}</div>
            <div className="text-[11.5px] text-dim">{s}</div>
          </div>
        ))}
      </div>
      {nothing ? (
        <Empty icon="chart" title="Nothing printed or planned this week"
          text={planPublished ? "Pieces show here as harvests are confirmed." : "Publish a weekly plan, then confirm harvests: both lines draw themselves."}
          href={canPlan ? "/app/plan" : undefined} cta="Open weekly plan" />
      ) : (
      <div className="px-5 pt-4 pb-4 flex-1 flex flex-col">
        <div className="relative flex-1 min-h-[220px]" role="img" aria-label={`Printed ${printed} of ${planned} planned pieces this week`}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
            <defs>
              <linearGradient id="prodFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--pri)" stopOpacity=".22" />
                <stop offset="1" stopColor="var(--pri)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((t) => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
            <path d={plannedLine} fill="none" stroke="var(--dim)" strokeWidth="1.5" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
            {done.length > 1 && <path d={`${printedLine} L${x(done.length - 1)},${H} L${x(0)},${H} Z`} fill="url(#prodFill)" />}
            <path d={printedLine} fill="none" stroke="var(--pri)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {ticks.map((t) => (
            <span key={t} className="absolute left-0 -translate-y-1/2 text-[10.5px] text-dim tabular-nums bg-s1 pr-1.5" style={{ top: `${(y(t) / H) * 100}%` }}>{t}</span>
          ))}
          {/* one hover column per day: dot, guide line and tooltip */}
          <div className="absolute inset-0 flex">
            {days.map((d) => (
              <div key={d.day} className="group relative flex-1">
                <div className="absolute inset-y-0 left-1/2 w-px bg-pri/25 opacity-0 group-hover:opacity-100" />
                {!d.future && (
                  <span className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-s1 bg-pri ${d.today ? "w-3 h-3 ring-4 ring-pri/20" : "w-2 h-2 opacity-0 group-hover:opacity-100"}`}
                    style={{ top: `${(y(d.printed) / H) * 100}%` }} />
                )}
                <div className="pointer-events-none absolute z-10 left-1/2 -translate-x-1/2 top-1 hidden group-hover:block rounded-lg border border-line bg-s1 shadow-[var(--shadow-lg)] px-3 py-2 text-[12px] whitespace-nowrap">
                  <div className="font-semibold">{d.day}{d.today ? " · today" : ""}</div>
                  <div className="text-mut tabular-nums">Planned {d.planned}</div>
                  {!d.future && <div className="text-pri tabular-nums font-medium">Printed {d.printed}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex mt-2">
          {days.map((d) => (
            <span key={d.day} className={`flex-1 text-center text-[11.5px] ${d.today ? "text-pri font-semibold" : "text-mut"}`}>{d.day}</span>
          ))}
        </div>
      </div>
      )}
    </Card>
  );
}

/* ---------- fleet ---------- */

function Fleet({ printers }: { printers: Printer[] }) {
  const groups = STATES.map((s) => ({ ...s, n: printers.filter((p) => p.state === s.key).length })).filter((g) => g.n);
  const r = 52, c = 2 * Math.PI * r;
  const busy = printers.filter((p) => p.state === "printing").length;
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((s, g) => s + g.n, 0));
  if (!printers.length) {
    return (
      <Card title="Fleet status" sub="No printers yet" className="h-full">
        <Empty icon="printer" title="Add your first printer" text="Bambu Lab, Klipper, Prusa or any other brand: they all land in one list." href="/app/printing" cta="Add printer" />
      </Card>
    );
  }
  return (
    <Card title="Fleet status" sub={`${printers.length} ${printers.length === 1 ? "printer" : "printers"} across all accounts`} action={<MoreLink href="/app/printing">Manage</MoreLink>} className="h-full">
      <div className="px-5 pb-5 flex-1 flex flex-col justify-center gap-5">
        <div className="relative mx-auto w-[168px] h-[168px]">
          <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" role="img" aria-label={groups.map((g) => `${g.n} ${g.label}`).join(", ")}>
            <circle cx="64" cy="64" r={r} fill="none" stroke="var(--s2)" strokeWidth="14" />
            {groups.map((g, i) => {
              const len = (g.n / printers.length) * c;
              return (
                <circle key={g.key} cx="64" cy="64" r={r} fill="none" stroke={g.color} strokeWidth="14"
                  strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-((starts[i] / printers.length) * c)} />
              );
            })}
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <div className="text-[30px] font-semibold leading-none tabular-nums">{Math.round((busy / printers.length) * 100)}%</div>
              <div className="text-[11.5px] text-mut mt-1">in use</div>
            </div>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
          {groups.map((g) => (
            <li key={g.key} className="flex items-center gap-2 text-[13px]">
              <i className="w-2.5 h-2.5 rounded-[3px] flex-none" style={{ background: g.color }} />
              <span className="text-mut flex-1 truncate">{g.label}</span>
              <span className="font-semibold tabular-nums">{g.n}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function PrinterGrid({ printers }: { printers: Printer[] }) {
  const order = ["failed", "harvest", "printing", "paused", "idle", "offline"];
  const sorted = [...printers].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  return (
    <Card title="Printers, live" sub="What needs you first, then what is running" action={<MoreLink href="/app/printing">All printers</MoreLink>} className="h-full">
      {!printers.length && <Empty icon="printer" title="No printers to show" text="Live status appears here as soon as a printer is added." href="/app/printing" cta="Add printer" />}
      <div className="px-5 pb-5 grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        {sorted.map((p) => {
          const s = stateOf(p.state);
          const alert = p.state === "failed" || p.state === "harvest";
          return (
            <Link key={p.id} href={`/app/printing?printer=${p.id}`} className={`rounded-lg border p-3 flex items-center gap-3 hover:border-pri/60 transition-colors ${alert ? "border-transparent" : "border-line"}`}
              style={alert ? { background: `color-mix(in srgb, ${s.color} 9%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${s.color} 35%, transparent)` } : undefined}>
              <Ring percent={p.state === "idle" || p.state === "offline" ? 0 : p.percent} color={s.color}>
                {p.state === "idle" ? "–" : `${p.percent}`}
              </Ring>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12.5px] font-semibold truncate">{p.name}</span>
                  <span className="text-[11px] text-dim truncate">{p.location}</span>
                </div>
                <div className="text-[12.5px] text-mut truncate">{p.job || "Nothing running"}</div>
                <div className="text-[11.5px] font-medium mt-0.5" style={{ color: alert ? s.color : undefined }}>
                  {p.state === "printing" && p.minutesLeft ? `${left(p.minutesLeft)} left` : s.label}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- orders pipeline ---------- */

const STAGES = [
  { key: "printed", label: "Printed" },
  { key: "sent", label: "Sent" },
  { key: "delivered", label: "Delivered" },
  { key: "billed", label: "Billed" },
  { key: "paid", label: "Paid" },
] as const;

function Orders({ orders, open }: { orders: Order[]; open: number }) {
  if (!orders.length) {
    return (
      <Card title="Order pipeline" sub="How far each open order has moved" className="h-full">
        <Empty icon="orders" title="No open orders" text="Enter an order and it shows here with its printed, sent, delivered, billed and paid progress." href="/app/orders" cta="Go to orders" />
      </Card>
    );
  }
  return (
    <Card title="Order pipeline" sub={open > orders.length ? `The ${orders.length} open orders due soonest, of ${open}` : "How far each open order has moved"}
      action={<MoreLink href="/app/orders">All orders</MoreLink>} className="h-full">
      <div className="hidden sm:grid grid-cols-[minmax(150px,1.3fr)_repeat(5,minmax(0,1fr))_84px] gap-3 px-5 pb-2 text-[11px] font-semibold uppercase tracking-wide text-dim">
        <span>Order</span>{STAGES.map((s) => <span key={s.key}>{s.label}</span>)}<span className="text-right">Due</span>
      </div>
      <ul className="border-t border-line divide-y divide-line">
        {orders.map((o) => {
          const d = dueIn(o.dueAt);
          return (
            <li key={o.id}>
              <Link href={`/app/orders?order=${o.id}`} className="grid grid-cols-2 sm:grid-cols-[minmax(150px,1.3fr)_repeat(5,minmax(0,1fr))_84px] gap-3 items-center px-5 py-3 hover:bg-s2/50 transition-colors">
              <div className="min-w-0 flex items-center gap-3">
                <span className="grid place-items-center w-8 h-8 rounded-lg bg-s2 text-[11px] font-semibold text-mut flex-none">
                  {o.client.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                </span>
                <div className="min-w-0">
                  <div className="font-medium text-[13.5px] truncate">{o.client}</div>
                  <div className="text-[11.5px] text-mut truncate"><span className="font-mono">{o.ref}</span> · {pcs(o.ordered)} · {o.type} · {o.status}</div>
                </div>
              </div>
              {STAGES.map((s) => {
                const pct = o.ordered ? Math.min(100, Math.round((o[s.key] / o.ordered) * 100)) : 0;
                return (
                  <div key={s.key} className="hidden sm:block" title={`${s.label}: ${o[s.key]} of ${o.ordered}`}>
                    <div className="h-1.5 rounded-full bg-s3 overflow-hidden">
                      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: pct === 100 ? "var(--ok)" : "var(--pri)" }} />
                    </div>
                    <div className="text-[11.5px] tabular-nums text-mut mt-1">{pct}%</div>
                  </div>
                );
              })}
              <div className="text-right">
                <span className={`pill ${o.risk === "urgent" ? "pill-urg" : o.risk === "attention" ? "pill-att" : ""}`}>
                  {d < 0 ? `${-d}d late` : d === 0 ? "Today" : d === 1 ? "1 day" : `${d} days`}
                </span>
              </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------- attention + money ---------- */

function Attention({ items, total, onOpen }: { items: Notice[]; total: number; onOpen: () => void }) {
  return (
    <Card title="Needs attention" sub="Clears itself when the cause is fixed"
      action={total > 0 ? <button onClick={onOpen} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-pri hover:underline whitespace-nowrap">View all {total}<Icon name="chev" size={13} /></button> : undefined}
      className="h-full">
      {!items.length && <Empty icon="check" title="All clear" text="Nothing needs you right now. Anything that does will show here by itself." />}
      <ul className="px-5 pb-4 flex flex-col">
        {items.map((n, i) => (
          <li key={n.id} className="flex gap-3">
            <div className="flex flex-col items-center pt-1.5">
              <span className={`dot dot-${n.level} ring-4 ${n.level === "urgent" ? "ring-urg/15" : n.level === "attention" ? "ring-att/15" : "ring-info/15"}`} />
              {i < items.length - 1 && <span className="w-px flex-1 bg-line mt-1.5" />}
            </div>
            <Link href={n.href || "/app"} className={`group min-w-0 flex-1 block ${i < items.length - 1 ? "pb-3.5" : ""}`}>
              <span className="block text-[13.5px] font-medium leading-snug group-hover:text-pri transition-colors">{n.title}</span>
              <span className="block text-[12.5px] text-mut truncate">{n.detail}</span>
              <span className="inline-block mt-1 text-[11px] font-medium text-dim uppercase tracking-wide">{n.areaLabel}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Money({ money }: { money: NonNullable<Dashboard["money"]> }) {
  const nothing = !money.billedThisMonth && !money.receivedThisMonth && !money.owed;
  // money received this month can settle older bills, so the gauge stops at 100%
  const pct = money.billedThisMonth ? Math.min(100, Math.round((money.receivedThisMonth / money.billedThisMonth) * 100)) : 0;
  const arc = Math.PI * 50;
  return (
    <Card title="Collections" sub="This month" action={<MoreLink href="/app/billing">Billing</MoreLink>} className="h-full">
      {nothing ? (
        <Empty icon="bill" title="No bills yet" text="A bill is made by itself when a parcel is delivered. Set your prices so it is ready to send." href="/app/billing" cta="Open billing" />
      ) : (
      <div className="px-5 pb-5 flex-1 flex flex-col gap-4">
        <div className="relative mx-auto w-[190px]">
          <svg viewBox="0 0 120 66" className="w-full" role="img" aria-label={`${pct}% of billed amount received`}>
            <path d="M10,60 A50,50 0 0 1 110,60" fill="none" stroke="var(--s3)" strokeWidth="10" strokeLinecap="round" />
            <path d="M10,60 A50,50 0 0 1 110,60" fill="none" stroke="var(--ok)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(pct / 100) * arc} ${arc}`} />
          </svg>
          <div className="absolute inset-x-0 bottom-0 text-center">
            <div className="text-[26px] font-semibold leading-none tabular-nums">{pct}%</div>
            <div className="text-[11.5px] text-mut mt-1">{money.billedThisMonth ? "of this month's bills received" : "nothing billed this month"}</div>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-line rounded-lg overflow-hidden border border-line text-[13px]">
          {[
            ["Billed", inr(money.billedThisMonth), ""],
            ["Received", inr(money.receivedThisMonth), "text-okfg"],
            ["Owed to you", inr(money.owed), ""],
            ["Overdue", inr(money.overdue), "text-urgfg"],
          ].map(([l, v, cls]) => (
            <div key={l} className="bg-s1 px-3.5 py-2.5">
              <dt className="text-[11.5px] text-mut">{l}</dt>
              <dd className={`font-semibold tabular-nums mt-0.5 ${cls}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      )}
    </Card>
  );
}

function GettingStarted({ isAdmin, canEdit, setup, modules }: { isAdmin: boolean; canEdit: boolean; setup: Dashboard["setup"]; modules: string[] }) {
  const all = [
    { on: true, done: true, icon: "building", title: "Create your farm", text: "Your workspace is ready.", href: undefined as string | undefined, cta: "" },
    { on: modules.includes("printing"), done: setup.printers, icon: "printer", title: "Add your printers", text: "Bambu Lab, Klipper, Prusa or any other brand, all in one list.", href: canEdit ? "/app/printing" : undefined, cta: "Add printer" },
    {
      on: true, done: setup.clients && setup.items, icon: "users", title: "Add clients and items",
      text: setup.clients && !setup.items ? "Clients are in. Now add the catalog of things you print." : !setup.clients && setup.items ? "Items are in. Now add the clients you sell to." : "Your client list and the catalog of things you print.",
      href: canEdit ? "/app/crm" : undefined, cta: "Open CRM",
    },
    { on: true, done: setup.team, icon: "shield", title: "Invite your team", text: "Managers, operators, packers and your accountant.", href: isAdmin ? "/app/team" : undefined, cta: "Add people" },
    { on: modules.includes("orders"), done: setup.firstOrder, icon: "orders", title: "Enter your first order", text: "From there the app tracks it to printed, sent, delivered, billed and paid.", href: canEdit ? "/app/orders" : undefined, cta: "New order" },
  ];
  const steps = all.filter((s) => s.on);
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-4 px-5 py-4 border-b border-line">
        <Ring percent={(doneCount / steps.length) * 100} color="var(--pri)" size={48}>{doneCount}/{steps.length}</Ring>
        <div className="flex-1 min-w-[200px]">
          <h2 className="text-[15px] font-semibold">Finish setting up your farm</h2>
          <p className="text-[13px] text-mut">Your dashboard fills in with live numbers as each step is done.</p>
        </div>
      </div>
      <ol className="grid sm:grid-cols-2 xl:grid-cols-none xl:grid-flow-col xl:auto-cols-fr gap-px bg-line">
        {steps.map((s) => (
          <li key={s.title} className="bg-s1 p-5 flex flex-col gap-3">
            <span className={`grid place-items-center w-9 h-9 rounded-lg ${s.done ? "bg-ok/12 text-okfg" : "bg-pri/10 text-pri"}`}>
              <Icon name={s.done ? "check" : s.icon} size={18} />
            </span>
            <div className="flex-1">
              <div className="font-semibold text-[13.5px]">{s.title}</div>
              <div className="text-[12.5px] text-mut mt-0.5">{s.text}</div>
            </div>
            {s.done ? <span className="text-[12.5px] font-medium text-okfg">Done</span>
              : s.href ? <Link href={s.href} className="btn btn-sm btn-pri self-start">{s.cta}<Icon name="arrow" size={13} /></Link>
              : <span className="text-[12.5px] text-dim">Ask your admin</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- page ---------- */

export default function HomePage() {
  const { session } = useSession();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  // wide screens remember the panel; phones always start with it closed
  const [panel, setPanel] = useState(() => localStorage.getItem(PANEL_KEY) === "1" && window.innerWidth >= 1280);

  const load = useCallback(() => {
    api<Dashboard>("/dashboard").then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const togglePanel = (open: boolean) => {
    setPanel(open);
    localStorage.setItem(PANEL_KEY, open ? "1" : "0");
  };
  const act = async (path: string, body?: unknown) => {
    await api(path, { method: "POST", body }).catch((e) => setError(e.message));
    load();
  };

  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  const total = data ? data.notifications.length : 0;
  const firstName = session.user.name.split(" ")[0];
  const role = session.user.role;
  const canEdit = role === "tenant_admin" || role === "manager";
  const modules = session.tenant!.modules;
  const has = (k: string) => modules.includes(k);
  const failed = data?.printers.filter((p) => p.state === "failed").length ?? 0;
  const printingNow = data?.printers.filter((p) => p.state === "printing").length ?? 0;
  const atRisk = data?.orderTotals?.atRisk ?? 0;
  const setupDone = !!data && (!has("printing") || data.setup.printers) && data.setup.clients && data.setup.items && data.setup.team && (!has("orders") || data.setup.firstOrder);

  return (
    <>
      <PageHeader title="Home" sub={session.tenant!.name}>
        <button onClick={() => togglePanel(true)} aria-label={`Notifications, ${total} open`} className="btn btn-ghost btn-sm !h-8">
          <Icon name="bell" size={15} />
          <span className="hidden sm:inline">Notifications</span>
          {total > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-urg text-white text-[11px] font-semibold grid place-items-center tabular-nums">{total}</span>}
        </button>
      </PageHeader>

      {error && <div role="alert" className="mx-4 sm:mx-6 mt-4 rounded-lg border border-urg/40 bg-urg/10 px-3 py-2 text-[13px] text-urgfg">{error}</div>}

      {!data ? (
        !error && (
          <div className="p-6 flex flex-col gap-4 animate-pulse" aria-busy="true">
            <div className="h-24 rounded-[10px] bg-s3" />
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 rounded-[10px] bg-s3" />)}</div>
            <div className="h-80 rounded-[10px] bg-s3" />
          </div>
        )
      ) : (
        <main className="p-4 sm:p-6 flex flex-col gap-4 w-full">
          {/* welcome band */}
          <section className="relative overflow-hidden rounded-[10px] border border-line bg-s1">
            <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(100deg, color-mix(in srgb, var(--pri) 9%, transparent), transparent 55%)" }} />
            <div className="relative flex flex-wrap items-center gap-x-6 gap-y-4 px-5 sm:px-6 py-5">
              <div className="flex-1 min-w-[240px]">
                <div className="text-[12.5px] text-mut">{today} · {ROLE_LABEL[role]}</div>
                <h2 className="text-[22px] font-semibold tracking-tight mt-0.5">{greeting()}, {firstName}</h2>
                <p className="text-[13.5px] text-mut mt-0.5">
                  {total
                    ? <>You have <b className="text-urgfg font-semibold">{data.counts.urgent} urgent</b> and <b className="text-attfg font-semibold">{total - data.counts.urgent} other</b> {total === 1 ? "thing" : "things"} waiting across the farm.</>
                    : data.hasData ? "Nothing is waiting for you right now." : "Welcome. Let's get your farm set up."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {total > 0 && <button onClick={() => togglePanel(true)} className="btn btn-sm btn-pri"><Icon name="bell" size={14} />Review {total} items</button>}
                {canEdit && has("printing") && <Link href="/app/printing" className="btn btn-sm btn-ghost"><Icon name="printer" size={14} />Add printer</Link>}
                {canEdit && <Link href="/app/crm" className="btn btn-sm btn-ghost"><Icon name="users" size={14} />Add client</Link>}
              </div>
            </div>
          </section>

          {!setupDone && <GettingStarted isAdmin={role === "tenant_admin"} canEdit={canEdit} setup={data.setup} modules={modules} />}

          {data.hasData && (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                {(has("printing") || has("plan")) && (
                  <Kpi icon="chart" label="Printed today" value={data.printedToday.toLocaleString("en-IN")} hint={data.printedToday === 1 ? "piece" : "pieces"}>
                    {data.production.some((d) => d.printed > 0)
                      ? <Sparkline values={data.production.filter((d) => !d.future).map((d) => d.printed)} />
                      : <div className="h-9 flex items-end text-[11.5px] text-dim">No harvest confirmed this week yet</div>}
                  </Kpi>
                )}
                {has("printing") && (
                  <Kpi icon="printer" label="Printers printing" value={`${printingNow}/${data.printers.length}`} tone={failed ? "urg" : "pri"} hint={failed ? `${failed} failed` : undefined}>
                    {data.printers.length ? (
                      <div className="flex gap-1 h-9 items-end" aria-hidden="true">
                        {data.printers.map((p) => (
                          <span key={p.id} title={`${p.name}: ${stateOf(p.state).label}`} className="flex-1 rounded-sm"
                            style={{ background: stateOf(p.state).color, height: `${Math.max(18, p.state === "printing" ? p.percent : p.state === "idle" ? 18 : 100)}%`, opacity: p.state === "idle" ? 0.5 : 1 }} />
                        ))}
                      </div>
                    ) : <div className="h-9 flex items-end text-[11.5px] text-dim">No printers added yet</div>}
                  </Kpi>
                )}
                {has("orders") && (
                  <Kpi icon="orders" label="Open orders" value={(data.orderTotals?.open ?? 0).toLocaleString("en-IN")} tone={atRisk ? "att" : "pri"}
                    hint={atRisk ? `${atRisk} at risk` : data.orderTotals?.open ? "all on time" : undefined}>
                    <div className="flex flex-col gap-1.5 justify-end h-9">
                      {data.orders.length > 0 && (
                        <div className="flex h-2 rounded-full overflow-hidden bg-s3">
                          {data.orders.map((o) => (
                            <span key={o.id} className="border-r-2 border-s1 last:border-0" title={`${o.client} ${o.ref}`}
                              style={{ flex: Math.max(1, o.ordered), background: o.risk === "urgent" ? "var(--urg)" : o.risk === "attention" ? "var(--att)" : "var(--pri)" }} />
                          ))}
                        </div>
                      )}
                      <div className="text-[11.5px] text-dim tabular-nums">
                        {data.orderTotals?.open ? `${pcs(data.orderTotals.pieces)} on order` : "No open orders"}
                      </div>
                    </div>
                  </Kpi>
                )}
                {data.money && (
                  <Kpi icon="bill" label="Owed to you" value={inr(data.money.owed)} tone={data.money.overdue ? "urg" : "ok"}
                    hint={data.money.overdue ? `${inr(data.money.overdue)} overdue` : undefined}>
                    <div className="flex flex-col gap-1.5 justify-end h-9">
                      {data.money.owed > 0 && (
                        <div className="flex h-2 rounded-full overflow-hidden bg-s3">
                          <span style={{ flex: Math.max(0, data.money.owed - data.money.overdue), background: "var(--pri)" }} />
                          <span style={{ flex: data.money.overdue, background: "var(--urg)" }} />
                        </div>
                      )}
                      <div className="text-[11.5px] text-dim">{data.money.owed > 0 ? "within terms · overdue" : "Nothing is owed right now"}</div>
                    </div>
                  </Kpi>
                )}
              </div>

              {/* a card is left out only when its module is switched off; with the module on and no data it shows an empty state */}
              <div className="grid xl:grid-cols-3 gap-4">
                {(has("printing") || has("plan")) && (
                  <div className={`${has("printing") ? "xl:col-span-2" : "xl:col-span-3"} min-w-0`}>
                    <ProductionChart days={data.production} planPublished={data.planPublished} canPlan={has("plan")} />
                  </div>
                )}
                {has("printing") && <Fleet printers={data.printers} />}
              </div>

              <div className="grid xl:grid-cols-3 gap-4">
                {has("orders") && <div className="xl:col-span-2 min-w-0"><Orders orders={data.orders} open={data.orderTotals?.open ?? 0} /></div>}
                <div className={has("orders") ? "min-w-0" : "xl:col-span-3 min-w-0"}>
                  <Attention items={data.notifications.slice(0, 5)} total={total} onOpen={() => togglePanel(true)} />
                </div>
              </div>

              <div className="grid xl:grid-cols-3 gap-4">
                {has("printing") && <div className={`${data.money ? "xl:col-span-2" : "xl:col-span-3"} min-w-0`}><PrinterGrid printers={data.printers} /></div>}
                {data.money && <div className={has("printing") ? "min-w-0" : "xl:col-span-3 min-w-0"}><Money money={data.money} /></div>}
              </div>
            </>
          )}

          <Card title="All areas" sub="Jump to any part of the farm">
            <div className="px-5 pb-5 grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
              {data.tiles.map((t) => {
                const nav = MODULE_NAV.find((m) => m.key === t.key);
                return (
                  <Link key={t.key} href={`/app/${nav?.path ?? t.key}`} className="group rounded-lg border border-line px-3.5 py-3 hover:border-pri/60 hover:bg-pri/[0.04] transition-colors">
                    <div className="flex items-center gap-2 text-mut group-hover:text-pri transition-colors">
                      <Icon name={nav?.icon ?? "layers"} size={14} />
                      <span className="text-[12.5px] font-medium flex-1 truncate">{t.name}</span>
                      {(t.level === "urgent" || t.level === "attention") && <span className={`dot dot-${t.level}`} title={t.level === "urgent" ? "Urgent" : "Needs attention"} />}
                    </div>
                    <div className="text-lg font-semibold leading-tight tabular-nums mt-1">{t.value}</div>
                    <div className="text-[11.5px] text-mut truncate">{t.label}</div>
                  </Link>
                );
              })}
            </div>
          </Card>
        </main>
      )}

      {data && panel && (
        <NotificationPanel
          items={data.notifications}
          onClose={() => togglePanel(false)}
          onSnooze={(id) => act(`/notifications/${id}/snooze`, { hours: 4 })}
          onDismiss={(id) => act(`/notifications/${id}/dismiss`)}
        />
      )}
    </>
  );
}
