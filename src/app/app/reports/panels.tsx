"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { inr } from "@/lib/api";
import { BarList, ColumnChart, Donut, TrendChart } from "./charts";
import { Card, type KpiDef, type ReportData, count, dash, monthName, num, pctText, shortDay } from "./ui";

/* What each of the nine reports shows above its table: a KPI row and its
 * charts, read straight from the API's `kpis` and `charts`. Nothing is
 * computed here beyond formatting. */

const A = "var(--pri)"; // first series
const B = "var(--att)"; // second series
const REF = "var(--dim)"; // a plan or target: dashed
const GOOD = "var(--ok)", BAD = "var(--urg)", WAIT = "var(--att)", REST = "var(--dim)";

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" ? (v as Rec) : {});
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const n0 = (v: unknown) => num(v) ?? 0;
const kg = (v: number) => `${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })} kg`;
const hrs = (v: number) => `${v.toLocaleString("en-IN", { maximumFractionDigits: 1 })} h`;
const rupees = (v: number) => inr(v);
const tone = (v: number | null, good: number, ok: number): KpiDef["tone"] => (v === null ? "pri" : v >= good ? "ok" : v >= ok ? "att" : "urg");

export interface Panel {
  kpis: KpiDef[];
  charts: ReactNode;
  /** Shown in place of the table when the report has no rows. */
  empty: ReactNode;
}
const Go = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="text-pri font-medium hover:underline">{children}</Link>;
const Empty = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="max-w-md mx-auto"><div className="font-semibold text-fg mb-1">{title}</div><div>{children}</div></div>
);
const Grid = ({ children }: { children: ReactNode }) => <div className="grid lg:grid-cols-2 gap-4">{children}</div>;

export function panelFor(d: ReportData): Panel {
  const k = rec(d.kpis);
  const c = rec(d.charts);
  switch (d.report) {
    case "digest": {
      const plan = rec(k.plan), orders = rec(k.orders), billing = rec(k.billing), fil = rec(k.filament);
      const days = list<{ day: string; planned: number; printed: number }>(c.days);
      const off = (p: Rec): KpiDef["hint"] => (p.available === false ? "Not on your plan" : undefined);
      return {
        kpis: [
          plan.available === false
            ? { icon: "plan", label: "Printed vs plan", value: "–", hint: off(plan) }
            : { icon: "plan", label: "Printed vs plan", value: pctText(plan.pct), hint: plan.published ? `${count(plan.printed)} of ${count(plan.planned)} pieces` : `${count(plan.printed)} printed · no plan published`, tone: tone(num(plan.pct), 90, 70), bar: num(plan.pct) },
          orders.available === false
            ? { icon: "orders", label: "Orders on time", value: "–", hint: off(orders) }
            : { icon: "orders", label: "Orders on time", value: pctText(orders.pct), hint: `${count(orders.onTime)} of ${count(orders.due)} due this week`, tone: tone(num(orders.pct), 90, 70), bar: num(orders.pct) },
          billing.available === false
            ? { icon: "bill", label: "Billed", value: "–", hint: off(billing) }
            : { icon: "bill", label: "Billed", value: rupees(n0(billing.billed)), hint: `${count(billing.bills)} ${n0(billing.bills) === 1 ? "bill" : "bills"} dated this week` },
          fil.available === false
            ? { icon: "spool", label: "Filament waste", value: "–", hint: off(fil) }
            : { icon: "spool", label: "Filament waste", value: `${n0(fil.wastePct)}%`, hint: `${kg(n0(fil.wasteKg))} wasted · ${kg(n0(fil.usedKg))} used`, tone: n0(fil.wastePct) <= 5 ? "ok" : n0(fil.wastePct) <= 10 ? "att" : "urg" },
        ],
        charts: (
          <Grid>
            <Card title="Printed against the plan" sub="Good pieces confirmed each day of the week">
              {plan.available === false ? <OffNote>Weekly plan is not on your plan.</OffNote> : (
                <TrendChart id="digest-days" labels={days.map((x) => shortDay(x.day))}
                  series={[{ name: "Printed", color: A, values: days.map((x) => x.printed) }, { name: "Planned", color: REF, dashed: true, values: days.map((x) => x.planned) }]}
                  summary={`Printed ${count(plan.printed)} of ${count(plan.planned)} planned pieces in the week`}
                  empty={<>Nothing was planned or printed in this week. Publish a plan under <Go href="/app/plan">Weekly plan</Go> and confirm harvests under <Go href="/app/printing">Printing</Go>.</>} />
              )}
            </Card>
            <Card title="Orders due this week" sub="Delivered in full on or before the due date">
              {orders.available === false ? <OffNote>Orders is not on your plan.</OffNote> : (
                <Donut center={pctText(orders.pct)} caption="on time"
                  segments={[{ label: "On time", value: n0(orders.onTime), color: GOOD }, { label: "Late", value: n0(orders.late), color: BAD }, { label: "Not due yet", value: n0(orders.pending), color: REST }]}
                  summary={`${count(orders.onTime)} on time, ${count(orders.late)} late, ${count(orders.pending)} not due yet`}
                  empty={<>No orders were due in this week. Orders appear here by their due date: add them under <Go href="/app/orders">Orders</Go>.</>} />
              )}
            </Card>
          </Grid>
        ),
        empty: <Empty title="Nothing happened in this week yet">The digest fills in as the team publishes a plan, confirms harvests, delivers orders and logs filament.</Empty>,
      };
    }
    case "production": {
      const byDay = list<{ day: string; busyHours: number; done: number; failed: number }>(c.byDay);
      const use = num(k.usePct);
      return {
        kpis: [
          { icon: "printer", label: "Printer use", value: pctText(k.usePct), hint: `${hrs(n0(k.busyHours))} busy of ${hrs(n0(k.availableHours))} available`, bar: use, tone: tone(use, 60, 30) },
          { icon: "check", label: "Finished jobs", value: count(k.done), hint: `${count(k.jobs)} jobs · ${count(k.unknown)} ended unseen`, tone: "ok" },
          { icon: "x", label: "Failed jobs", value: count(k.failed), hint: num(k.failurePct) === null ? "No finished or failed jobs" : `${k.failurePct}% of finished + failed`, tone: n0(k.failed) ? "urg" : "ok" },
          { icon: "clock", label: "Waiting for harvest", value: num(k.avgHarvestWaitHours) === null ? "–" : hrs(n0(k.avgHarvestWaitHours)), hint: `average per plate · ${count(k.waitingNow)} waiting now`, tone: n0(k.waitingNow) ? "att" : "pri" },
        ],
        charts: (
          <>
            <Grid>
              <Card title="Busy hours per day" sub="From the job log, by the day a job started">
                <TrendChart id="prod-busy" labels={byDay.map((x) => shortDay(x.day))} series={[{ name: "Busy hours", color: A, values: byDay.map((x) => x.busyHours) }]} format={hrs}
                  summary={`${hrs(n0(k.busyHours))} busy across ${count(k.printers)} printers`}
                  empty={<>No print jobs in this range. Jobs are logged as printers run: see <Go href="/app/printing">Printing</Go>.</>} />
              </Card>
              <Card title="Finished vs failed" sub="Jobs that ended in the range">
                <Donut center={count(k.jobs)} caption="jobs"
                  segments={list<{ label: string; count: number }>(c.results).map((r, i) => ({ label: r.label, value: r.count, color: [GOOD, BAD, REST][i] ?? REST }))}
                  summary={`${count(k.done)} finished, ${count(k.failed)} failed, ${count(k.unknown)} unknown`}
                  empty="No jobs ended in this range." />
              </Card>
            </Grid>
            <Grid>
              <Card title="Failures by printer">
                <BarList items={list<{ label: string; count: number }>(c.failuresByPrinter).map((x) => ({ label: x.label, value: x.count }))} color={BAD}
                  summary="Failed jobs per printer" empty="No failed jobs in this range." />
              </Card>
              <Card title="Failures by item">
                <BarList items={list<{ label: string; count: number }>(c.failuresByItem).map((x) => ({ label: x.label, value: x.count }))} color={BAD}
                  summary="Failed jobs per item" empty="No failed jobs in this range." />
              </Card>
            </Grid>
            <div className="card px-5 py-3 text-[13px] text-mut flex items-start gap-2.5">
              <span className="pill">Not available yet</span>
              <span>Idle time with nothing planned is not shown: the app does not log idle time or its reason yet, so there is no figure rather than a guess.</span>
            </div>
          </>
        ),
        empty: <Empty title="No printers or jobs to report">Add printers under <Go href="/app/printing">Printing</Go>. Each print then appears in the job log and in this report.</Empty>,
      };
    }
    case "orders": {
      const byDay = list<{ day: string; orders: number }>(c.placedByDay);
      const on = num(k.onTimePct);
      return {
        kpis: [
          { icon: "orders", label: "Open orders now", value: count(k.openNow), hint: `${count(k.atRiskNow)} at risk`, tone: n0(k.atRiskNow) ? "att" : "pri" },
          { icon: "check", label: "On-time delivery", value: pctText(k.onTimePct), hint: `${count(k.onTime)} on time · ${count(k.late)} late of ${count(k.due)} due`, bar: on, tone: tone(on, 90, 70) },
          { icon: "truck", label: "Order to delivery", value: dash(k.avgOrderToDeliveryDays, " days"), hint: `average over ${count(k.delivered)} delivered` },
          { icon: "plus", label: "Extras sent", value: count(k.extrasPieces), hint: `pieces in ${count(k.extrasParcels)} ${n0(k.extrasParcels) === 1 ? "parcel" : "parcels"}` },
        ],
        charts: (
          <Grid>
            <Card title="Orders placed" sub={`${count(k.placed)} orders · ${count(k.piecesOrdered)} pieces in the range`}>
              <TrendChart id="orders-placed" labels={byDay.map((x) => shortDay(x.day))} series={[{ name: "Orders placed", color: A, values: byDay.map((x) => x.orders) }]}
                summary={`${count(k.placed)} orders placed in the range`}
                empty={<>No orders were placed in this range. Add one under <Go href="/app/orders">Orders</Go>.</>} />
            </Card>
            <Card title="Orders due in the range" sub="Delivered in full on or before the due date">
              <Donut center={pctText(k.onTimePct)} caption="on time"
                segments={list<{ label: string; count: number }>(c.onTime).map((r, i) => ({ label: r.label, value: r.count, color: [GOOD, BAD, REST][i] ?? REST }))}
                summary={`${count(k.onTime)} on time, ${count(k.late)} late, ${count(k.notDueYet)} not due yet`}
                empty="No orders were due in this range." />
            </Card>
          </Grid>
        ),
        empty: <Empty title="No orders in this range">Orders placed or due in the range are listed here with their delivery day. Start under <Go href="/app/orders">Orders</Go>.</Empty>,
      };
    }
    case "online": {
      const byDay = list<{ day: string; revenue: number }>(c.revenueByDay);
      const on = num(k.dispatchOnTimePct);
      return {
        kpis: [
          { icon: "bag", label: "Online orders", value: count(k.orders), hint: `${count(k.cancelled)} cancelled · ${count(k.returned)} returned` },
          { icon: "bill", label: "Revenue", value: rupees(n0(k.revenue)), hint: num(k.avgOrderValue) === null ? "No orders" : `${rupees(n0(k.avgOrderValue))} average order`, tone: "ok" },
          { icon: "truck", label: "Dispatch on time", value: pctText(k.dispatchOnTimePct), hint: `${count(k.dispatchedOnTime)} on time · ${count(k.dispatchedLate)} late`, bar: on, tone: tone(on, 95, 80) },
          { icon: "layers", label: "Shelf stock turns", value: num(k.shelfTurns) === null ? "–" : `${k.shelfTurns}×`, hint: `${count(k.shelfSoldPieces)} pieces sold · ${count(k.shelfClosing)} on the shelf` },
        ],
        charts: (
          <Grid>
            <Card title="Revenue per day" sub="By the day an order was placed">
              <TrendChart id="online-rev" labels={byDay.map((x) => shortDay(x.day))} series={[{ name: "Revenue", color: A, values: byDay.map((x) => x.revenue) }]} format={rupees}
                summary={`${rupees(n0(k.revenue))} of online orders in the range`}
                empty={<>No online orders in this range. Enter marketplace and website orders under <Go href="/app/online-orders">Online orders</Go>.</>} />
            </Card>
            <Card title="Revenue by channel">
              <BarList items={list<{ label: string; value: number }>(c.revenueByChannel)} format={rupees} summary="Revenue per sales channel" empty="No channel sold anything in this range." />
            </Card>
          </Grid>
        ),
        empty: <Empty title="No online orders in this range">Add a sales channel and its orders under <Go href="/app/online-orders">Online orders</Go>; each channel then gets a row here.</Empty>,
      };
    }
    case "clients": {
      const billing = k.billing === true;
      return {
        kpis: [
          { icon: "users", label: "Clients who ordered", value: count(k.clients), hint: `${count(k.orders)} orders in the range` },
          { icon: "layers", label: "Pieces ordered", value: count(k.pieces), hint: num(k.avgOrderPieces) === null ? "No orders" : `${k.avgOrderPieces} pieces per order` },
          billing
            ? { icon: "clock", label: "Days to pay", value: dash(k.avgDaysToPay, " days"), hint: "bill date to paid in full" }
            : { icon: "clock", label: "Days to pay", value: "–", hint: "Billing is not on your plan" },
          billing
            ? { icon: "bill", label: "Owed now", value: rupees(n0(k.owed)), hint: `${rupees(n0(k.overdue))} overdue`, tone: n0(k.overdue) ? "urg" : "ok" }
            : { icon: "bill", label: "Owed now", value: "–", hint: "Billing is not on your plan" },
        ],
        charts: (
          <Grid>
            <Card title="Volume by client" sub="Pieces on orders placed in the range">
              <BarList items={list<{ label: string; value: number }>(c.piecesByClient)} summary="Pieces ordered per client"
                empty={<>No client ordered in this range. Add clients under <Go href="/app/crm">Clients &amp; CRM</Go> and their orders under <Go href="/app/orders">Orders</Go>.</>} />
            </Card>
            <Card title="Owed by client" sub="As of today">
              {billing
                ? <BarList items={list<{ label: string; value: number }>(c.owedByClient)} format={rupees} color={B} summary="Amount owed per client" empty="Nobody owes anything right now." />
                : <OffNote>Billing is not on your plan, so amounts owed are not shown.</OffNote>}
            </Card>
          </Grid>
        ),
        empty: <Empty title="No client activity in this range">Clients appear here once they place an order or have a bill. Start under <Go href="/app/crm">Clients &amp; CRM</Go>.</Empty>,
      };
    }
    case "money": {
      const byMonth = list<{ month: string; billed: number; received: number }>(c.byMonth);
      return {
        kpis: [
          { icon: "bill", label: "Billed", value: rupees(n0(k.billed)), hint: `${count(k.bills)} ${n0(k.bills) === 1 ? "bill" : "bills"} in the range` },
          { icon: "check", label: "Received", value: rupees(n0(k.received)), hint: n0(k.tds) ? `plus ${rupees(n0(k.tds))} TDS deducted` : "money that came in", tone: "ok" },
          { icon: "clock", label: "Owed now", value: rupees(n0(k.owed)), hint: "across all bills, as of today", tone: n0(k.owed) ? "att" : "ok" },
          { icon: "bell", label: "Overdue now", value: rupees(n0(k.overdue)), hint: `${count(k.overdueBills)} ${n0(k.overdueBills) === 1 ? "bill" : "bills"} past due`, tone: n0(k.overdue) ? "urg" : "ok" },
        ],
        charts: (
          <Grid>
            <Card title="Billed and received by month">
              <ColumnChart labels={byMonth.map((x) => monthName(x.month))} format={rupees}
                series={[{ name: "Billed", color: A, values: byMonth.map((x) => x.billed) }, { name: "Received", color: B, values: byMonth.map((x) => x.received) }]}
                summary={`Billed ${rupees(n0(k.billed))} and received ${rupees(n0(k.received))} in the range`}
                empty={<>Nothing was billed or received in this range. Bills are made when a parcel is delivered: see <Go href="/app/billing">Billing</Go>.</>} />
            </Card>
            <Card title="Owed by client" sub="As of today">
              <BarList items={list<{ label: string; value: number }>(c.owedByClient)} format={rupees} color={B} summary="Amount owed per client" empty="Nobody owes anything right now." />
            </Card>
          </Grid>
        ),
        empty: <Empty title="No bills or payments yet">Bills appear when parcels are delivered, and payments when you record them under <Go href="/app/billing">Billing</Go>.</Empty>,
      };
    }
    case "filament": {
      const byDay = list<{ day: string; usedKg: number; wasteKg: number }>(c.byDay);
      const trend = list<{ day: string; line: string; pricePerKg: number }>(c.priceTrend);
      const waste = n0(k.wastePct);
      return {
        kpis: [
          { icon: "spool", label: "Filament used", value: kg(n0(k.usedKg)), hint: "from the stock log" },
          { icon: "x", label: "Waste", value: `${waste}%`, hint: `${kg(n0(k.wasteKg))} wasted`, tone: waste <= 5 ? "ok" : waste <= 10 ? "att" : "urg", bar: waste },
          { icon: "bill", label: "Spend", value: rupees(n0(k.spend)), hint: `${kg(n0(k.boughtKg))} bought` },
          { icon: "chart", label: "Average ₹ per kg", value: num(k.avgPricePerKg) === null ? "–" : rupees(n0(k.avgPricePerKg)), hint: "before GST, bought in the range" },
        ],
        charts: (
          <>
            <Grid>
              <Card title="Kg per day" sub="Used and wasted">
                <TrendChart id="fil-days" labels={byDay.map((x) => shortDay(x.day))} format={kg}
                  series={[{ name: "Used", color: A, values: byDay.map((x) => x.usedKg) }, { name: "Wasted", color: B, values: byDay.map((x) => x.wasteKg) }]}
                  summary={`${kg(n0(k.usedKg))} used and ${kg(n0(k.wasteKg))} wasted in the range`}
                  empty={<>No filament was used in this range. Usage is logged from print jobs and under <Go href="/app/filament">Filament</Go>.</>} />
              </Card>
              <Card title="Kg by line" sub="Used + wasted">
                <BarList items={list<{ label: string; value: number }>(c.byLine)} format={kg} summary="Kilograms per filament line" empty="No line was used in this range." />
              </Card>
            </Grid>
            <Grid>
              <Card title="Kg by location">
                <BarList items={list<{ label: string; usedKg: number; wasteKg: number }>(c.byLocation).map((l) => ({ label: l.label, value: Math.round((l.usedKg + l.wasteKg) * 1000) / 1000 }))}
                  format={kg} summary="Kilograms per location" empty="No location used filament in this range." />
              </Card>
              <Card title="₹ per kg over time" sub="Each confirmed purchase, oldest first">
                <TrendChart id="fil-price" labels={trend.map((x) => shortDay(x.day))} format={rupees} series={[{ name: "₹ per kg", color: A, values: trend.map((x) => x.pricePerKg) }]}
                  summary={`${trend.length} confirmed purchases`}
                  empty={<>No confirmed supplier bills yet. Enter and confirm one under <Go href="/app/filament">Filament</Go> to start the trend.</>} />
              </Card>
            </Grid>
          </>
        ),
        empty: <Empty title="No filament activity in this range">Lines appear here once filament is used, wasted or bought. Set up lines under <Go href="/app/filament">Filament</Go>.</Empty>,
      };
    }
    case "delivery": {
      const late = num(k.latePct);
      const byDay = list<{ day: string; parcels: number }>(c.shippedByDay);
      return {
        kpis: [
          { icon: "truck", label: "Parcels shipped", value: count(k.parcels), hint: `${count(k.delivered)} delivered · ${count(k.inTransit)} on the way` },
          { icon: "clock", label: "Days in transit", value: dash(k.avgTransitDays, " days"), hint: "average, delivered parcels" },
          { icon: "bell", label: "Late", value: pctText(k.latePct), hint: `${count(k.late)} late`, tone: late === null ? "pri" : late <= 5 ? "ok" : late <= 15 ? "att" : "urg", bar: late },
          { icon: "inbox", label: "Returns", value: count(k.returned), hint: num(k.returnPct) === null ? "No parcels" : `${k.returnPct}% of parcels`, tone: n0(k.returned) ? "att" : "ok" },
        ],
        charts: (
          <>
            <Grid>
              <Card title="Average days in transit by location" sub="Shipped day to delivered day">
                <BarList items={list<{ label: string; value: number }>(c.transitByLocation)} format={(v) => `${v} days`} summary="Average days in transit per ships-from location"
                  empty={n0(k.delivered) ? "Every delivered parcel arrived the day it was shipped." : <>No delivered parcels in this range. Log parcels under <Go href="/app/delivery">Stock &amp; delivery</Go>.</>} />
              </Card>
              <Card title="How parcels ended up">
                <Donut center={count(k.parcels)} caption="parcels"
                  segments={list<{ label: string; count: number }>(c.outcome).map((r, i) => ({ label: r.label, value: r.count, color: [GOOD, BAD, REST, WAIT][i] ?? REST }))}
                  summary={list<{ label: string; count: number }>(c.outcome).map((r) => `${r.count} ${r.label.toLowerCase()}`).join(", ")}
                  empty="No parcels were shipped in this range." />
              </Card>
            </Grid>
            <Card title="Parcels shipped per day">
              <TrendChart id="del-days" labels={byDay.map((x) => shortDay(x.day))} series={[{ name: "Parcels", color: A, values: byDay.map((x) => x.parcels) }]}
                summary={`${count(k.parcels)} parcels shipped in the range`} empty="No parcels were shipped in this range." />
            </Card>
          </>
        ),
        empty: <Empty title="No parcels in this range">Parcels are counted by the day they were shipped. Log one under <Go href="/app/delivery">Stock &amp; delivery</Go>.</Empty>,
      };
    }
    default: {
      // plan accuracy
      const byWeek = list<{ week: string; planned: number; printed: number }>(c.byWeek);
      const carried = list<{ week: string; item: string; planned: number; printed: number; left: number; weeksCarried: number }>(c.carriedItems);
      const acc = num(k.accuracyPct);
      return {
        kpis: [
          { icon: "plan", label: "Printed vs plan", value: pctText(k.accuracyPct), hint: `${count(k.printed)} of ${count(k.planned)} pieces`, bar: acc, tone: tone(acc, 90, 70) },
          { icon: "cal", label: "Weeks with a plan", value: `${count(k.weeksWithPlan)} of ${count(k.weeks)}`, hint: "published plans in the range" },
          { icon: "arrow", label: "Items carried over", value: count(k.carriedItems), hint: `${count(k.carriedPieces)} pieces left unfinished`, tone: n0(k.carriedItems) ? "att" : "ok" },
          { icon: "layers", label: "Pieces printed", value: count(k.printed), hint: "in weeks that had a plan" },
        ],
        charts: (
          <Grid>
            <Card title="Planned vs printed per week">
              <ColumnChart labels={byWeek.map((x) => shortDay(x.week))}
                series={[{ name: "Planned", color: REF, values: byWeek.map((x) => x.planned) }, { name: "Printed", color: A, values: byWeek.map((x) => x.printed) }]}
                summary={`Printed ${count(k.printed)} of ${count(k.planned)} planned pieces`}
                empty={<>No plan was published and nothing was printed in these weeks. Generate and publish a plan under <Go href="/app/plan">Weekly plan</Go>.</>} />
            </Card>
            <Card title="Carried-over items" sub="Unfinished when the next week's plan was published">
              {carried.length ? (
                <ul className="flex flex-col divide-y divide-line -my-1">
                  {carried.slice(0, 8).map((x, i) => (
                    <li key={i} className="flex items-center gap-3 py-2 text-[13px]">
                      <span className="flex-1 min-w-0 truncate font-medium">{x.item}</span>
                      <span className="text-mut whitespace-nowrap">week of {shortDay(x.week)}</span>
                      <span className={`pill ${x.weeksCarried >= 2 ? "pill-urg" : "pill-att"}`}>{x.left} left</span>
                    </li>
                  ))}
                  {carried.length > 8 && <li className="py-2 text-[12.5px] text-mut">and {carried.length - 8} more</li>}
                </ul>
              ) : <div className="grid place-items-center min-h-[180px] text-center text-[13px] text-mut">Nothing was carried over in these weeks.</div>}
            </Card>
          </Grid>
        ),
        empty: <Empty title="No weeks in this range">Each Monday–Sunday week gets a row once the range covers it.</Empty>,
      };
    }
  }
}

export function OffNote({ children }: { children: ReactNode }) {
  return (
    <div className="grid place-items-center min-h-[180px] text-center">
      <div><span className="pill mb-2">Not on your plan</span><p className="text-[13px] text-mut max-w-xs">{children}</p></div>
    </div>
  );
}
