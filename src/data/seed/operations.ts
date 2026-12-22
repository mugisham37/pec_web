import type { Approval, ApprovalRule, ApprovalRuleVersion, ApprovalSubject, DepartmentId, Receipt, Requisition, RequisitionStatus, RoleSlug, User } from "../../domain/index.ts";
import { APPROVAL_LIMITS, matchRule, REFUND_THRESHOLD, resolveApprovalRoute, STOCK_WRITE_OFF_THRESHOLD } from "../../domain/rules.ts";
import { addDays, at, today } from "../clock.ts";
import { ACCOUNT, LEDGER, type Ledger } from "./ledger.ts";
import { pad, type Rng } from "./rng.ts";
import { userId } from "./people.ts";

type R = [title: string, dept: DepartmentId, requester: string, status: RequisitionStatus, items: [string, number, number][], payee: string, code: string, link?: { type: string; id: string }];
const REQS: R[] = [
  ["Office stationery Q3", "admin", "Eric Mugabo", "reconciled", [["Paper, pens, folders", 1, 185_000]], "Librairie Caritas", LEDGER.supplies],
  ["Stage lights – Fashion Week", "events", "Fabrice Nkusi", "reconciled", [["LED par lights hire", 12, 45_000]], "Kigali Sound Pro", LEDGER.eventCosts, { type: "event", id: "evt-rwanda-fashion-week-2026" }],
  ["Fuel for site visits", "real-estate", "Theogene Nsengimana", "reconciled", [["Fuel vouchers", 4, 50_000]], "Merez Petroleum", LEDGER.transport],
  ["Packaging boxes", "ecommerce", "Yvonne Umutoni", "reconciled", [["Shipping boxes (500)", 1, 380_000]], "Rwanda Packaging Co", LEDGER.supplies],
  ["Laptop for accountant", "finance", "Samuel Niyonzima", "reconciled", [["HP ProBook 450", 1, 1_150_000]], "Nyota Electronics Wholesale", LEDGER.equipment],
  ["Gospel Night ushers", "events", "Aline Mukamana", "reconciled", [["Ushers × 2 days", 20, 15_000]], "Umurava Staffing", LEDGER.eventCosts, { type: "event", id: "evt-bk-arena-gospel-night" }],
  ["Water pump repair – Gacuriro", "real-estate", "Theogene Nsengimana", "reconciled", [["Pump rewinding", 1, 520_000]], "AquaFix Plumbing", LEDGER.repairs],
  ["Instagram ads – October", "ecommerce", "Ange Uwineza", "reconciled", [["Sponsored posts", 1, 600_000]], "Meta Platforms", LEDGER.marketing],
  ["Tech Summit badges", "events", "Moses Iradukunda", "reconciled", [["Printed badges", 400, 1_200]], "Twiga Print", LEDGER.eventCosts, { type: "event", id: "evt-kigali-tech-summit" }],
  ["Comedy night security", "events", "Aline Mukamana", "receipts-submitted", [["Guards × night", 12, 25_000]], "KK Security Ltd", LEDGER.eventCosts, { type: "event", id: "evt-inzozi-comedy-night" }],
  ["Generator fuel – Food Festival", "events", "Fabrice Nkusi", "receipts-submitted", [["Diesel 200 L", 1, 380_000], ["Jerrycans (4)", 4, 10_000], ["Transport to venue", 1, 30_000]], "Merez Petroleum", LEDGER.eventCosts, { type: "event", id: "evt-kigali-food-festival" }],
  ["Courier bikes service", "ecommerce", "Olivier Mugenzi", "receipts-submitted", [["Service × 4 bikes", 4, 65_000]], "Moto Garage Kicukiro", LEDGER.transport],
  ["Locks for Kiyovu units", "real-estate", "Claudine Ingabire", "receipts-submitted", [["Smart locks", 6, 48_000]], "Kigali Gates & Doors", LEDGER.repairs],
  ["Transport for venue visit", "events", "Aline Mukamana", "paid", [["Taxi hire", 1, 120_000]], "Yego Cabs", LEDGER.transport],
  ["Christmas window display", "ecommerce", "Ange Uwineza", "paid", [["Decor materials", 1, 340_000]], "Simba Home Supplies", LEDGER.marketing],
  ["Painting – Kacyiru stairwell", "real-estate", "Jean Bosco Habimana", "paid", [["Paint and labour", 1, 1_480_000]], "Color Masters Ltd", LEDGER.repairs],
  ["Generator purchase – Kacyiru Heights", "real-estate", "Jean Bosco Habimana", "paid", [["Diesel generator 60 kVA", 1, 5_800_000], ["Installation", 1, 400_000]], "PowerGen Rwanda Ltd", LEDGER.equipment, { type: "property", id: "prop-kacyiru-heights" }],
  ["Jazz Night posters", "events", "Moses Iradukunda", "paid", [["A2 posters", 300, 1_000]], "Twiga Print", LEDGER.marketing, { type: "event", id: "evt-kigali-jazz-night" }],
  ["Accounting software licence", "finance", "Jeanne Uwamahoro", "paid", [["QuickBooks annual", 1, 980_000]], "Intuit", LEDGER.supplies],
  ["Payment terminals", "ecommerce", "Olivier Mugenzi", "approved", [["Card POS terminal", 2, 280_000]], "BK TecHouse", LEDGER.equipment],
  ["Countdown stage build", "events", "Eric Habimana", "approved", [["Stage and truss", 1, 3_900_000]], "Kigali Sound Pro", LEDGER.eventCosts, { type: "event", id: "evt-new-year-countdown" }],
  ["Distribution board – Remera Plaza", "real-estate", "Theogene Nsengimana", "approved", [["DB board and breakers", 1, 1_200_000]], "PowerGen Rwanda Ltd", LEDGER.repairs, { type: "property", id: "prop-remera-plaza" }],
  ["Team offsite", "admin", "Eric Mugabo", "approved", [["Venue and lunch", 25, 30_000]], "Lake Kivu Serena", LEDGER.supplies],
  ["Marketing campaign Q1", "events", "Moses Iradukunda", "pending-approval", [["Radio and social ads", 1, 2_400_000]], "Isano Studio", LEDGER.marketing],
  ["Sound system rental – Kigali Jazz Night", "events", "Aline Mukamana", "pending-approval", [["Line array PA hire", 1, 1_850_000]], "Kigali Sound Pro", LEDGER.eventCosts, { type: "event", id: "evt-kigali-jazz-night" }],
  ["Cleaning supplies Q1", "admin", "Eric Mugabo", "pending-approval", [["Detergents and mops", 1, 95_000]], "Simba Home Supplies", LEDGER.supplies],
  ["Security staff – Jazz Night", "events", "Fabrice Nkusi", "pending-approval", [["Guards × night", 12, 15_000]], "KK Security Ltd", LEDGER.eventCosts, { type: "event", id: "evt-kigali-jazz-night" }],
  ["Office internet – January", "admin", "Eric Mugabo", "pending-approval", [["Fibre top-up", 1, 30_000]], "Liquid Telecom Rwanda", LEDGER.utilities],
  ["Gate motor – Nyarutarama Villas", "real-estate", "Claudine Ingabire", "pending-approval", [["Gate motor replacement", 1, 780_000]], "Kigali Gates & Doors", LEDGER.repairs, { type: "property", id: "prop-nyarutarama-villas" }],
  ["Warehouse shelving", "ecommerce", "Yvonne Umutoni", "pending-approval", [["Steel shelving units", 8, 410_000]], "Kigali Kitchenware", LEDGER.equipment],
  ["Solar backup – Gacuriro", "real-estate", "Jean Bosco Habimana", "pending-approval", [["Solar inverter system", 1, 7_400_000]], "SolarTech Rwanda", LEDGER.equipment, { type: "property", id: "prop-gacuriro-apartments" }],
  ["New Year gala florals", "events", "Aline Mukamana", "changes-requested", [["Table flowers", 15, 35_000]], "Kigali Blooms", LEDGER.eventCosts, { type: "event", id: "evt-new-year-gala-dinner" }],
  ["Photo shoot – new products", "ecommerce", "Ange Uwineza", "changes-requested", [["Studio day", 1, 450_000]], "Isano Studio", LEDGER.marketing],
  ["Staff Christmas party", "admin", "Eric Mugabo", "rejected", [["Dinner and DJ", 30, 45_000]], "Heaven Restaurant", LEDGER.supplies],
  ["Drone for property photos", "real-estate", "Claudine Ingabire", "rejected", [["DJI Mini 4", 1, 1_300_000]], "Dubai Gadgets Import", LEDGER.equipment],
  ["VIP lounge furniture", "events", "Fabrice Nkusi", "rejected", [["Lounge set hire", 1, 2_600_000]], "Kigali Event Rentals", LEDGER.eventCosts],
  ["Uniforms for riders", "ecommerce", "Didier Gasana", "cancelled", [["Branded jackets", 6, 25_000]], "Muhabura Textiles", LEDGER.supplies],
  ["Signage – Gisozi Shops", "real-estate", "Theogene Nsengimana", "draft", [["Shop signboards", 8, 60_000]], "Twiga Print", LEDGER.repairs],
  ["Ticket scanners", "events", "Emmanuel Twagira", "draft", [["Handheld scanners", 2, 380_000]], "Nyota Electronics Wholesale", LEDGER.equipment],
  ["Barcode printer", "ecommerce", "Yvonne Umutoni", "draft", [["Zebra label printer", 1, 520_000]], "Nyota Electronics Wholesale", LEDGER.equipment],
];

const FUEL_RECEIPTS: Record<string, { vendor: string; amount: number; ebm: boolean; lines: string[] }[]> = {
  "Generator fuel – Food Festival": [
    { vendor: "Kigali Fuel Station – Remera", amount: 352_000, ebm: true, lines: ["DIESEL 200.00 L × 1,760"] },
    { vendor: "Simba Hardware Kimironko", amount: 40_000, ebm: true, lines: ["JERRYCAN 20 L × 4 @ 10,000"] },
    { vendor: "Moto transport (J. Habyarimana)", amount: 30_000, ebm: false, lines: ["Transport fuel drums to venue"] },
  ],
};

const approverFor = (role: RoleSlug, dept: DepartmentId, users: User[]) =>
  users.find((u) => u.role === role && u.status === "active" && (role !== "department-manager" || u.department === dept))?.id;

/** Pending items that wait on their last step, so the CEO has a decision on S07. */
const AT_LAST_STEP = new Set(["REQ-2026-0061"]);

export function seedOperations(rng: Rng, ledger: Ledger, users: User[], extra: { subject: ApprovalSubject; id: string; ref: string; title: string; amount: number; department: DepartmentId; requesterId: string; createdAt: string }[]) {
  const requisitions: Requisition[] = [];
  const approvals: Approval[] = [];
  const receipts: Receipt[] = [];
  const roleOf = new Map(users.map((u) => [u.id, u.role]));
  const rulesSeed = defaultApprovalRules();

  const route = (subject: ApprovalSubject, sid: string, ref: string, title: string, amount: number, dept: DepartmentId, requesterId: string, submitted: string, outcome: "all" | "pending" | "rejected" | "changes-requested") => {
    const steps = resolveApprovalRoute({ subject, amount, department: dept, requesterRole: roleOf.get(requesterId) });
    // Pending items stop part-way: earlier steps approved, the current one waiting.
    const coin = steps.length > 1 && rng.chance(0.5); // always drawn so the rng sequence never shifts
    const stopAt = outcome === "all" ? steps.length : Math.max(0, steps.length - 1 - (coin && !AT_LAST_STEP.has(ref) ? 1 : 0));
    let t = submitted;
    steps.forEach((role, i) => {
      t = at(addDays(t.slice(0, 10), 1), `${10 + i}:15`);
      const decided = i < stopAt;
      const decision = decided ? "approved" : i === stopAt ? (outcome === "rejected" ? "rejected" : outcome === "changes-requested" ? "changes-requested" : "pending") : "pending";
      const approverId = approverFor(role, dept, users);
      if (i > stopAt && outcome !== "pending") return;
      approvals.push({
        id: `apr-${sid}-${i + 1}`, createdAt: submitted, subject: { type: subject, id: sid, ref }, title, amount, departmentId: dept, requesterId, step: i + 1, approverRole: role,
        ...(approverId && { approverId }), decision, dueAt: at(addDays(submitted.slice(0, 10), 2 + i), "17:00"),
        ...(decision !== "pending" && { decidedAt: t > at(today(), "09:00") ? at(today(), "08:30") : t }),
        ...(decision === "rejected" && { comment: "Not in this year's budget. Re-submit in Q1." }),
        ...(decision === "changes-requested" && { comment: "Please attach a second quote." }),
        ...(decision === "approved" && role === "ceo" && { comment: "Approved. Get a 2-year warranty." }),
      });
    });
    return t;
  };

  REQS.forEach(([title, dept, requester, status, items, payee, code, link], i) => {
    const n = 31 + i;
    const id = `req-${pad(n)}`;
    const requesterId = userId(requester);
    const amount = items.reduce((s, [, q, p]) => s + q * p, 0);
    const created = status === "pending-approval" || status === "draft" || status === "changes-requested" ? addDays(today(), -rng.int(0, 4)) : addDays("2026-07-08", i * 4);
    const req: Requisition = {
      id, ref: `REQ-2026-${pad(n)}`, createdAt: at(created, "09:10"), createdBy: requesterId, title, purpose: `${title}.`, departmentId: dept, requesterId, category: code,
      items: items.map(([description, qty, unitPrice]) => ({ description, qty, unitPrice })), payee: { name: payee, bank: "Bank of Kigali", accountMasked: `••${rng.int(1000, 9999)}` },
      ...(link && { link }), neededBy: addDays(created, 10), status, payMethod: amount < 200_000 ? "momo" : "bank",
      attachments: status === "draft" ? [] : [{ id: `att-${id}-1`, name: `Quote_${payee.split(" ")[0]}.pdf`, sizeBytes: 180_000 + n * 1_000 }, ...(amount > 1_000_000 ? [{ id: `att-${id}-2`, name: `Quote_alternative_${n}.pdf`, sizeBytes: 150_000 + n * 900 }] : [])],
    };
    req.payee.tin = `10${pad(n * 7_919 % 10_000_000, 7)}`;
    if (status !== "draft") {
      req.submittedAt = at(created, "09:15");
      const matched = matchRule(rulesSeed, { subject: "requisition", amount, department: dept, category: code, requesterRole: roleOf.get(requesterId) }).rule;
      if (matched) req.route = { ruleId: matched.id, ruleName: matched.name, version: 1 };
      const outcome = status === "pending-approval" ? "pending" : status === "rejected" ? "rejected" : status === "changes-requested" ? "changes-requested" : status === "cancelled" ? "pending" : "all";
      const lastDecision = route("requisition", id, req.ref, title, amount, dept, requesterId, req.submittedAt, outcome);
      if (status === "cancelled") for (const a of approvals) if (a.subject.id === id && a.decision === "pending") a.decision = "skipped";
      if (outcome === "all") req.approvedAmount = amount;
      if (status === "paid" || status === "receipts-submitted" || status === "reconciled") {
        const paidDay = addDays(lastDecision.slice(0, 10), 1) > today() ? today() : addDays(lastDecision.slice(0, 10), 1);
        const method = amount < 200_000 ? "momo" : "bank";
        const accountId = amount <= 150_000 ? ACCOUNT.petty : ACCOUNT.bk;
        const transactionId = ledger.add({ date: paidDay, time: "14:00", amount, direction: "out", accountId, ledgerCode: code, departmentId: dept, method: accountId === ACCOUNT.petty ? "cash" : method, description: `${req.ref} – ${title}`, counterparty: payee, source: { type: "requisition", id } });
        req.payment = { accountId, method: accountId === ACCOUNT.petty ? "cash" : method, paidAt: at(paidDay, "14:00"), transactionId };
        if (status !== "paid") {
          // The fuel advance is the S35 demo: diesel came in under budget, transport has a handwritten receipt.
          const special = FUEL_RECEIPTS[title];
          const parts = special ?? items.map(([d, q, p]) => ({ vendor: payee, amount: q * p, ebm: true, lines: [`${d}  ${q} × ${p.toLocaleString("en-US")}`] }));
          parts.forEach((part, k) => {
            const date = addDays(paidDay, 1);
            const ebmNumber = part.ebm ? `EBM-2026-${11_800 + n * 3 + k}` : undefined;
            receipts.push({
              id: `rcp-${id}-${k + 1}`, createdAt: at(addDays(paidDay, 3)), createdBy: requesterId, requisitionId: id, amount: part.amount, date, vendor: part.vendor, documentId: `doc-rcp-${id}-${k + 1}`,
              status: status === "reconciled" ? "accepted" : "submitted", line: k, ...(ebmNumber && { ebmNumber }),
              text: [part.vendor, `${date} 14:22`, ...part.lines, `TOTAL  ${part.amount.toLocaleString("en-US")} RWF`, ebmNumber ? `EBM N°: ${ebmNumber}` : "Handwritten – no EBM number"],
            });
          });
        }
      }
    }
    requisitions.push(req);
  });

  // Other things waiting for approval (bills, payouts, POs, refunds).
  for (const e of extra) route(e.subject, e.id, e.ref, e.title, e.amount, e.department, e.requesterId, e.createdAt, "pending");

  const approvalRules = defaultApprovalRules();
  const approvalRuleVersions: ApprovalRuleVersion[] = [...new Set(approvalRules.map((r) => r.subject))].map((subject) => ({
    id: `arv-${subject}-1`, subject, version: 1, publishedAt: "2026-07-01T09:00:00+02:00", publishedBy: userId("Diane Kamanzi"),
    note: "First rules, matching the approval limits in the finance policy.", changes: ["Published the first rules"], rules: approvalRules.filter((r) => r.subject === subject),
  }));
  return { requisitions, approvals, receipts, approvalRules, approvalRuleVersions };
}

const rule = (subject: ApprovalSubject, id: string, order: number, name: string, conditions: ApprovalRule["conditions"], steps: RoleSlug[], extra: Partial<ApprovalRule> = {}): ApprovalRule => ({
  id, subject, order, name, enabled: true, fallback: false, conditions, steps, reminderHours: 24, escalateHours: 48, escalateTo: "ceo", requireRejectComment: true, quotesAbove: null, ...extra,
});
const fallback = (subject: ApprovalSubject, id: string, name = "Everything else (fallback)") => rule(subject, id, 99, name, [], ["department-manager"], { fallback: true });

/**
 * Published rules per flow. They reproduce the approval ladder (manager ≤ 2M → finance ≤ 5M →
 * CEO), so the seed's stored routes and the live engine agree until someone edits a rule in S37.
 */
export function defaultApprovalRules(): ApprovalRule[] {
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
