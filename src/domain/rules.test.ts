import { test } from "node:test";
import assert from "node:assert/strict";
import {
  commission, grossFromNet, inclusiveTotals, invoiceTotals, lateFee, netFromGross, payoutFor,
  rentSchedule, resolveApprovalRoute, roundHalfUp, vatOnNet, withholding, withinLimit,
  APPROVAL_LIMITS, REFUND_THRESHOLD, STOCK_WRITE_OFF_THRESHOLD,
} from "./rules.ts";
import type { ApprovalRule, ApprovalSubject, RoleSlug } from "./index.ts";

// The default ladder written out as rules.
const rule = (subject: ApprovalSubject, id: string, order: number, name: string, conditions: ApprovalRule["conditions"], steps: RoleSlug[], extra: Partial<ApprovalRule> = {}): ApprovalRule => ({
  id, subject, order, name, enabled: true, fallback: false, conditions, steps, reminderHours: 24, escalateHours: 48, escalateTo: "ceo", requireRejectComment: true, quotesAbove: null, ...extra,
});
const fallback = (subject: ApprovalSubject, id: string, name = "Everything else (fallback)") => rule(subject, id, 99, name, [], ["department-manager"], { fallback: true });

function defaultApprovalRules(): ApprovalRule[] {
  const lim = APPROVAL_LIMITS["finance-manager"]!;
  return [
    rule("requisition", "rule-req-small", 0, "Small spend, any department", [{ field: "amount", op: "lte", value: 100_000 }], ["department-manager"], { quotesAbove: 1_000_000 }),
    rule("requisition", "rule-req-ceo", 1, "Large spend – needs CEO", [{ field: "amount", op: "gt", value: lim }], ["department-manager", "finance-manager", "ceo"], { quotesAbove: 1_000_000 }),
    { ...fallback("requisition", "rule-req-fallback"), quotesAbove: 1_000_000 },
    rule("payout", "rule-payout-large", 0, "Large payouts – needs CEO", [{ field: "amount", op: "gt", value: lim }], ["department-manager", "finance-manager", "ceo"]),
    fallback("payout", "rule-payout-fallback"),
    fallback("purchase-order", "rule-po-fallback"),
    rule("refund", "rule-refund-large", 0, `Refunds above ${REFUND_THRESHOLD.toLocaleString("en-US")}`, [{ field: "amount", op: "gt", value: REFUND_THRESHOLD }], ["department-manager"]),
    fallback("refund", "rule-refund-fallback"),
    rule("stock-write-off", "rule-wo-large", 0, `Write-offs above ${STOCK_WRITE_OFF_THRESHOLD.toLocaleString("en-US")}`, [{ field: "amount", op: "gt", value: STOCK_WRITE_OFF_THRESHOLD }], ["department-manager"]),
    fallback("stock-write-off", "rule-wo-fallback"),
    fallback("price-change", "rule-price-fallback"),
    fallback("bill", "rule-bill-fallback"),
    fallback("contract", "rule-contract-fallback"),
    // Q3: PAYE & RSSB payments prepared by an accountant; the ladder adds the CEO above the finance limit.
    rule("tax-return", "rule-tax-fallback", 99, "Tax payments (fallback)", [], ["finance-manager"], { fallback: true }),
  ];
}

test("roundHalfUp is half-up and symmetric", () => {
  assert.equal(roundHalfUp(2.5), 3);
  assert.equal(roundHalfUp(-2.5), -3);
  assert.equal(roundHalfUp(2.4999), 2);
});

test("VAT 18% net ↔ gross", () => {
  assert.equal(vatOnNet(1_000_000), 180_000);
  assert.equal(vatOnNet(25), 5); // 4.5 → 5
  assert.equal(vatOnNet(1000, "exempt"), 0);
  assert.deepEqual(grossFromNet(15_000), { net: 15_000, vat: 2_700, gross: 17_700 });
  assert.deepEqual(netFromGross(17_700), { net: 15_000, vat: 2_700, gross: 17_700 });
  const r = netFromGross(35_000);
  assert.equal(r.net + r.vat, 35_000);
  assert.equal(r.vat, 5_339);
});

test("VAT is rounded per line, not on the total", () => {
  // 3 lines of 25 net: 4.5 VAT each → 5 per line = 15, vs 13.5 → 14 on the total.
  const t = invoiceTotals([25, 25, 25].map((p) => ({ quantity: 1, unitPrice: p, vat: "standard" as const })));
  assert.deepEqual(t, { subtotal: 75, vat: 15, total: 90 });
  const inc = inclusiveTotals([{ quantity: 2, unitPrice: 15_000, vat: "standard" }, { quantity: 1, unitPrice: 9_000, vat: "exempt" }]);
  assert.deepEqual(inc, { net: 34_424, vat: 4_576, gross: 39_000 });
});

test("withholding 15%", () => {
  assert.equal(withholding(1_240_000), 186_000);
  assert.equal(withholding(3), 0);
  assert.equal(withholding(5), 1); // 0.75 → 1
});

test("approval limits", () => {
  assert.ok(withinLimit("department-manager", 2_000_000));
  assert.ok(!withinLimit("department-manager", 2_000_001));
  assert.ok(withinLimit("finance-manager", 5_000_000));
  assert.ok(withinLimit("ceo", 999_000_000));
  assert.ok(!withinLimit("accountant", 1));
  assert.ok(withinLimit("department-staff", 50_000, 100_000));
});

test("approval routes climb until a limit covers the amount", () => {
  const r = (amount: number, extra: Partial<Parameters<typeof resolveApprovalRoute>[0]> = {}) =>
    resolveApprovalRoute({ subject: "requisition", amount, department: "real-estate", ...extra });
  assert.deepEqual(r(1_850_000), ["department-manager"]);
  assert.deepEqual(r(2_000_001), ["department-manager", "finance-manager"]);
  assert.deepEqual(r(6_200_000), ["department-manager", "finance-manager", "ceo"]);
  assert.deepEqual(r(95_000, { department: "admin" }), ["finance-manager"]);
  assert.deepEqual(r(7_000_000, { department: "finance" }), ["finance-manager", "ceo"]);
});

test("requester never approves their own request", () => {
  const r = resolveApprovalRoute({ subject: "requisition", amount: 450_000, department: "events", requesterRole: "department-manager" });
  assert.deepEqual(r, ["finance-manager"]);
  const ceo = resolveApprovalRoute({ subject: "requisition", amount: 9_000_000, department: "finance", requesterRole: "ceo" });
  assert.deepEqual(ceo, ["finance-manager"]);
});

test("write-offs over 100,000 and refunds over 200,000 need approval", () => {
  assert.deepEqual(resolveApprovalRoute({ subject: "stock-write-off", amount: 100_000, department: "ecommerce" }), []);
  assert.deepEqual(resolveApprovalRoute({ subject: "stock-write-off", amount: 100_001, department: "ecommerce" }), ["department-manager"]);
  assert.deepEqual(resolveApprovalRoute({ subject: "refund", amount: 65_000, department: "ecommerce" }), []);
  assert.deepEqual(resolveApprovalRoute({ subject: "refund", amount: 250_000, department: "ecommerce" }), ["department-manager"]);
});

test("late fee: 5% after 10 days grace", () => {
  assert.equal(lateFee(350_000, "2026-12-01", "2026-12-11"), 0);
  assert.equal(lateFee(350_000, "2026-12-01", "2026-12-12"), 17_500);
  assert.equal(lateFee(0, "2026-11-01", "2026-12-21"), 0);
});

test("commission and payout", () => {
  assert.equal(commission(2_400_000, 1000), 240_000);
  assert.equal(commission(105, 1000), 11); // 10.5 → 11
  assert.deepEqual(payoutFor(2_400_000, 1000, 60_000), { gross: 2_400_000, commission: 240_000, deductions: 60_000, net: 2_100_000 });
});

test("rent schedule", () => {
  const monthly = rentSchedule({ start: "2026-01-15", end: "2026-12-14", rent: 350_000, frequency: "monthly", dueDay: 5 });
  assert.equal(monthly.length, 12);
  assert.deepEqual(monthly[0], { period: "2026-01", dueDate: "2026-01-05", amount: 350_000 });
  assert.equal(monthly[11].period, "2026-12");
  const q = rentSchedule({ start: "2026-01-01", end: "2026-07-31", rent: 900_000, frequency: "quarterly", dueDay: 31 });
  assert.deepEqual(q.map((r) => [r.dueDate, r.amount]), [["2026-01-31", 900_000], ["2026-04-30", 900_000], ["2026-07-31", 300_000]]);
});

test("order totals and VAT", async () => {
  const { orderTotal, orderVat } = await import("./rules.ts");
  const o = { lines: [{ unitPrice: 15_000, qty: 2, discount: 0 }, { unitPrice: 9_000, qty: 1, discount: 1_000 }], discount: 500, deliveryFee: 1_500 };
  assert.equal(orderTotal(o), 39_000);
  // 30,000 → 4,576; 8,000 → 1,220; 1,000 → 153
  assert.equal(orderVat(o), 4_576 + 1_220 + 153);
});

test("rules pick the steps; the ladder still covers the amount", async () => {
  const { matchRule, quotesRequired } = await import("./rules.ts");
  const rules = defaultApprovalRules();
  const req = (amount: number, extra: Partial<Parameters<typeof resolveApprovalRoute>[0]> = {}) => ({ subject: "requisition" as const, amount, department: "events" as const, ...extra });
  // Default rules reproduce the ladder exactly.
  for (const amount of [50_000, 1_850_000, 2_400_000, 7_400_000])
    for (const department of ["events", "admin", "finance"] as const)
      assert.deepEqual(resolveApprovalRoute(req(amount, { department }), rules), resolveApprovalRoute(req(amount, { department })));
  assert.equal(matchRule(rules, req(6_400_000)).rule?.id, "rule-req-ceo");
  assert.deepEqual(matchRule(rules, req(6_400_000)).skipped.map((s) => s.reason), ["amount above its limit"]);
  assert.equal(quotesRequired(rules, req(1_850_000)), 2);
  assert.equal(quotesRequired(rules, req(900_000)), 0);
  // A new rule sends Events production through Finance even under 2M.
  const edited = [...rules, { ...rules[0]!, id: "r-ev", order: 0, name: "Events – production", conditions: [{ field: "department" as const, op: "in" as const, value: ["events" as const] }, { field: "category" as const, op: "in" as const, value: ["5300"] }], steps: ["department-manager" as const, "finance-manager" as const] }];
  assert.deepEqual(resolveApprovalRoute(req(1_200_000, { category: "5300" }), edited), ["department-manager", "finance-manager"]);
  assert.deepEqual(resolveApprovalRoute(req(1_200_000, { category: "5600" }), edited), ["department-manager"]);
  // A rule that stops below the amount's limit is topped up by the ladder.
  const weak = rules.map((r) => (r.id === "rule-req-ceo" ? { ...r, steps: ["department-manager" as const] } : r));
  assert.deepEqual(resolveApprovalRoute(req(6_000_000), weak), ["department-manager", "finance-manager", "ceo"]);
  // Disabled rules are skipped with a reason.
  const off = rules.map((r) => (r.id === "rule-req-small" ? { ...r, enabled: false } : r));
  assert.equal(matchRule(off, req(50_000)).skipped[0]?.reason, "turned off");
});

test("quick approve only when every gate passes", async () => {
  const { canQuickApprove } = await import("./rules.ts");
  const ok = { canApprove: true, amount: 500_000, limit: 2_000_000, checksOk: true, needsPayChoice: false };
  assert.ok(canQuickApprove(ok));
  assert.ok(canQuickApprove({ ...ok, limit: null, amount: 90_000_000 }));
  assert.ok(!canQuickApprove({ ...ok, canApprove: false }));
  assert.ok(!canQuickApprove({ ...ok, amount: 2_000_001 }));
  assert.ok(!canQuickApprove({ ...ok, limit: undefined }));
  assert.ok(!canQuickApprove({ ...ok, checksOk: false }));
  assert.ok(!canQuickApprove({ ...ok, needsPayChoice: true }));
});
