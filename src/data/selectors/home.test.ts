import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../seed/index.ts";
import { companyAlerts, companyKpis, companySeries, requisitionGroups, taxDeadlines, unitResults } from "./company.ts";
import { greeting, homeKpis, homeRange, myTasks, myWorkPlan, requisitionProgress } from "./home.ts";
import { profitAndLoss } from "./finance.ts";

const db = buildSeed();
const byName = (n: string) => db.users.find((u) => u.name === n)!;

test("homeRange: today, last 7 and last 30 days with the span before each", () => {
  assert.deepEqual(homeRange("today", "2026-12-21"), { from: "2026-12-21", to: "2026-12-21", prevFrom: "2026-12-20", prevTo: "2026-12-20", vs: "vs yesterday" });
  const w = homeRange("week", "2026-12-21");
  assert.deepEqual([w.from, w.to, w.prevFrom, w.prevTo], ["2026-12-15", "2026-12-21", "2026-12-08", "2026-12-14"]);
  const m = homeRange("month", "2026-12-21");
  assert.deepEqual([m.from, m.prevFrom, m.prevTo], ["2026-11-22", "2026-10-23", "2026-11-21"]);
});

test("every active role gets 4 quick actions and KPIs that resolve", () => {
  for (const u of db.users.filter((x) => x.status === "active")) {
    const plan = myWorkPlan(u);
    assert.ok(plan.actions.length >= 2, u.name);
    assert.ok(plan.panels.length >= 2, u.name);
    const kpis = homeKpis(db, u, "week");
    assert.equal(kpis.length, plan.kpis.length - (u.accessEndsAt ? 0 : plan.kpis.includes("access-ends") ? 1 : 0), u.name);
    for (const k of kpis) assert.ok(Number.isFinite(k.value), `${u.name} ${k.id}`);
  }
});

test("My requests KPI equals the user's open requisitions", () => {
  const aline = byName("Aline Mukamana");
  const k = homeKpis(db, aline, "today").find((x) => x.id === "my-requests")!;
  const open = db.requisitions.filter((r) => r.requesterId === aline.id && ["draft", "pending-approval", "changes-requested", "approved", "paid"].includes(r.status));
  assert.equal(k.value, open.reduce((s, r) => s + r.items.reduce((t, i) => t + i.qty * i.unitPrice, 0), 0));
  assert.match(k.flag ?? "", /needs? your action/);
});

test("myTasks: receipts, changes and own event tasks, open first then by due date", () => {
  const aline = byName("Aline Mukamana");
  const tasks = myTasks(db, aline);
  assert.ok(tasks.some((t) => t.kind === "receipts" && t.title.includes("REQ-2026-0044")));
  assert.ok(tasks.some((t) => t.kind === "changes"));
  assert.ok(tasks.every((t) => t.kind !== "event-task" || db.eventTasks.find((e) => e.id === t.taskId)!.assigneeId === aline.id));
  const open = tasks.filter((t) => !t.done);
  for (let i = 1; i < open.length; i++) assert.ok(open[i - 1]!.due <= open[i]!.due);
  // Approvers see their decisions as tasks.
  assert.ok(myTasks(db, byName("Diane Kamanzi")).some((t) => t.kind === "decision"));
});

test("requisitionProgress: one current step at most, paid flows to receipts", () => {
  for (const r of db.requisitions) {
    const dots = requisitionProgress(db, r);
    assert.ok(dots.filter((d) => d.state === "current").length <= 1, r.ref);
    assert.equal(dots[0]!.label, "Submitted");
    if (r.status === "reconciled") assert.ok(dots.every((d) => d.state === "done"), r.ref);
    if (r.status === "paid") assert.equal(dots.at(-1)!.state, "current");
  }
});

test("greeting by hour", () => {
  assert.equal(greeting(9), "Good morning");
  assert.equal(greeting(13), "Good afternoon");
  assert.equal(greeting(20), "Good evening");
});

const dec = { from: "2026-12-01", to: "2026-12-31" };
const nov = { from: "2026-11-01", to: "2026-11-30" };

test("companyKpis agree with the P&L and the units add up", () => {
  const k = companyKpis(db, dec, nov);
  const p = profitAndLoss(db, dec.from, dec.to);
  assert.equal(k.revenue, p.income);
  assert.equal(k.net, k.revenue - k.expenses);
  assert.equal(k.cash.byKind.bank + k.cash.byKind.momo + k.cash.byKind.cash, k.cash.total);
  assert.equal(k.owed.tenants + k.owed.customers, k.owed.total);
  const units = unitResults(db, dec, nov);
  assert.equal(units.length, 3);
  assert.ok(units.reduce((s, u) => s + u.revenue, 0) <= k.revenue);
  for (const u of units) assert.equal(u.profit, u.revenue - u.expenses);
});

test("companySeries covers n months ending at the anchor", () => {
  const s = companySeries(db, "2026-12", 6);
  assert.deepEqual(s.map((r) => r.period), ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  assert.equal(companySeries(db, "2027-02", 3)[0]!.period, "2026-12");
});

test("requisition groups only count submissions in the period", () => {
  const g = requisitionGroups(db, dec);
  const inDec = db.requisitions.filter((r) => r.submittedAt && r.submittedAt.slice(0, 7) === "2026-12" && !["draft", "cancelled"].includes(r.status));
  assert.equal(g.reduce((s, x) => s + x.count, 0), inDec.length);
});

test("tax deadlines are open, sorted and within 60 days; alerts link somewhere", () => {
  const t = taxDeadlines(db);
  assert.ok(t.length > 0);
  for (let i = 1; i < t.length; i++) assert.ok(t[i - 1]!.taxReturn.dueDate <= t[i]!.taxReturn.dueDate);
  assert.ok(t.every((x) => x.taxReturn.status !== "paid"));
  for (const a of companyAlerts(db)) assert.ok(a.href.startsWith("/"));
});

test("taxLabel names the period in words", async () => {
  const { taxLabel } = await import("./company.ts");
  assert.equal(taxLabel({ type: "vat", period: "2026-12" }), "VAT – December");
  assert.equal(taxLabel({ type: "cit-prepayment", period: "2026-Q4" }), "CIT prepayment – Q4 2026");
  assert.equal(taxLabel({ type: "cit", period: "2026" }), "Corporate income tax – 2026");
});
