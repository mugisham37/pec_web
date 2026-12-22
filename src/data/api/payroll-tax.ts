/**
 * S61 PAYE & RSSB return and S61-b WHT return. Amounts come from payroll lines and the tax rates
 * in force; the late penalty is an estimate and is never paid here (RRA assesses it).
 *
 * Who does what (plan-2 §3): accountants prepare, post payroll, file and send the payment for
 * approval; a finance manager or the CEO pays within their limit, or anyone with taxes:edit pays
 * once the `tax-return` approval is through.
 */
import type {
  Document,
  Notification,
  TaxReturn,
  Transaction,
} from "../../domain/index.ts";
import { resolveApprovalRoute, withinLimit } from "../../domain/rules.ts";
import { ROLE_LABELS } from "../../domain/people.ts";
import { nowIso, addDays, periodEnd, today } from "../clock.ts";
import { getDb, mutate, nextRef } from "../db.ts";
import { LEDGER } from "../seed/ledger.ts";
import { ACCOUNT } from "../seed/ledger.ts";
import { accountBalance } from "../selectors/finance.ts";
import { isLocked } from "../selectors/finance-views.ts";
import { TAX_LABEL, taxPeriodLabel } from "../selectors/compliance.ts";
import {
  deptLabel,
  payeLines,
  payeReturnView,
  whtLines,
} from "../selectors/payroll-tax.ts";
import {
  ApiError,
  actor,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";

const fmt = (n: number) => n.toLocaleString("en-US");
const label = (period: string) => `PAYE & RSSB ${taxPeriodLabel(period)}`;
/** Who may pay without an approval: finance manager or CEO, within their own limit. */
export const canPayDirect = (role: string, amount: number) =>
  (role === "finance-manager" || role === "ceo") &&
  withinLimit(role as "ceo", amount);

function returnsOf(period: string) {
  const db = getDb();
  const paye =
    db.taxReturns.find((r) => r.type === "paye" && r.period === period) ??
    notFound(`PAYE return for ${taxPeriodLabel(period)}`);
  const rssb =
    db.taxReturns.find((r) => r.type === "rssb" && r.period === period) ??
    notFound(`RSSB return for ${taxPeriodLabel(period)}`);
  return { paye, rssb };
}

function doc(
  r: TaxReturn,
  name: string,
  link: Document["link"] = { type: "tax-return", id: r.id },
): Document {
  const me = actor();
  return {
    id: newId("doc"),
    createdAt: nowIso(),
    createdBy: me.id,
    name,
    folder: "tax",
    mime: "application/pdf",
    sizeBytes: 184_000,
    version: 1,
    uploaderId: me.id,
    uploadedAt: nowIso(),
    link,
    locked: true,
    confidential: false,
  };
}

/** Everything the PAYE & RSSB page needs. */
export const getPayeReturn = (period: string) =>
  request(() => {
    const user = authorize("taxes", "view");
    const db = getDb();
    const v = payeReturnView(db, period);
    if (!v.paye) notFound(`PAYE return for ${taxPeriodLabel(period)}`);
    const ids = [v.paye!.id, v.rssb?.id];
    const prev = db.taxReturns
      .filter((r) => r.type === "paye" && r.period < period && r.filedAt)
      .sort((a, b) => b.period.localeCompare(a.period))[0];
    return {
      ...v,
      company: db.company,
      canPayDirect: canPayDirect(user.role, v.amount),
      payments: db.transactions.filter(
        (t) => t.source?.type === "tax-return" && ids.includes(t.source.id),
      ),
      documents: db.documents.filter(
        (d) => d.link?.type === "tax-return" && ids.includes(d.link.id),
      ),
      history: db.auditEvents
        .filter(
          (e) =>
            (e.entity.type === "tax-return" && ids.includes(e.entity.id)) ||
            (e.entity.type === "payroll" && e.entityRef.includes(period)),
        )
        .sort((a, b) => b.at.localeCompare(a.at)),
      previous: prev && {
        period: prev.period,
        filedAt: prev.filedAt!,
        ack: prev.acknowledgement,
      },
      approverNames: Object.fromEntries(
        v.approval.steps.map((s) => [
          s.id,
          db.users.find((u) => u.id === s.approverId)?.name ??
            ROLE_LABELS[s.approverRole],
        ]),
      ),
    };
  });

/**
 * Books the month's payroll: salary expense per department (from the lines) out of the pay
 * account, and PAYE + employee RSSB withheld back in (they're paid to RRA/RSSB later).
 */
export const postPayroll = (period: string, accountId: string = ACCOUNT.bk) =>
  request(() => {
    authorize("taxes", "edit");
    authorize("transactions", "create");
    const db = getDb();
    const { rows, totals } = payeLines(db, period);
    if (!rows.length)
      throw new ApiError(
        `There are no payroll lines for ${taxPeriodLabel(period)}.`,
        "invalid",
      );
    if (payeReturnView(db, period).books.posted)
      throw new ApiError(
        `${taxPeriodLabel(period)} payroll is already posted.`,
        "conflict",
      );
    const date = periodEnd(period) < today() ? periodEnd(period) : today();
    if (isLocked(db, date))
      throw new ApiError(`${taxPeriodLabel(period)} is locked.`, "conflict");
    const acc =
      db.accounts.find((a) => a.id === accountId) ?? notFound("Account");
    if (totals.net > accountBalance(db, accountId))
      throw new ApiError(
        `Not enough in ${acc.name} — choose another account.`,
        "invalid",
      );
    const me = actor();
    const byDept = new Map<string, number>();
    for (const r of rows)
      byDept.set(r.departmentId, (byDept.get(r.departmentId) ?? 0) + r.gross);
    let ref = nextRef(db.transactions, "TX", "2026", 6);
    const txs: Transaction[] = [];
    const add = (
      t: Omit<
        Transaction,
        | "id"
        | "ref"
        | "createdAt"
        | "createdBy"
        | "date"
        | "accountId"
        | "method"
        | "status"
        | "reference"
      >,
    ) => {
      txs.push({
        id: newId("tx"),
        ref,
        createdAt: nowIso(),
        createdBy: me.id,
        date,
        accountId,
        method: "bank",
        status: "cleared",
        reference: `PAYROLL-${period}`,
        ...t,
      });
      ref = ref.replace(/(\d+)$/, (n) =>
        String(Number(n) + 1).padStart(n.length, "0"),
      );
    };
    for (const [dept, gross] of byDept)
      add({
        amount: gross,
        direction: "out",
        ledgerCode: LEDGER.salaries,
        departmentId: dept as "finance",
        description: `Salaries ${period} · ${deptLabel(dept)}`,
        counterparty: "Staff payroll",
        source: { type: "payroll", id: period },
      });
    add({
      amount: totals.paye + totals.rssbEmployee,
      direction: "in",
      ledgerCode: LEDGER.paye,
      departmentId: "finance",
      description: `PAYE and RSSB withheld ${period}`,
      counterparty: "Staff payroll",
    });
    mutate((d) => ({ transactions: [...d.transactions, ...txs] }));
    audit({
      action: "post",
      entity: { type: "payroll", id: period },
      entityRef: `Payroll ${period}`,
      summary: `Posted ${taxPeriodLabel(period)} payroll · ${fmt(totals.gross)} RWF gross`,
      module: "taxes",
    });
    return { gross: totals.gross, net: totals.net };
  });

/** Starts the `tax-return` approval for paying the month's PAYE + RSSB. */
export const sendPayeForApproval = (period: string, note?: string) =>
  request(() => {
    const user = authorize("taxes", "edit");
    const db = getDb();
    const v = payeReturnView(db, period);
    const { paye } = returnsOf(period);
    if (v.status === "paid")
      throw new ApiError(`${label(period)} is already paid.`, "conflict");
    if (!v.books.matches)
      throw new ApiError(
        `Post ${taxPeriodLabel(period)} payroll first so the return matches the books.`,
        "conflict",
      );
    if (v.approval.state === "pending")
      throw new ApiError(
        "This payment is already waiting for approval.",
        "conflict",
      );
    if (v.approval.state === "approved")
      throw new ApiError("This payment is already approved.", "conflict");
    const route = resolveApprovalRoute(
      {
        subject: "tax-return",
        amount: v.amount,
        department: "finance",
        requesterRole: user.role,
      },
      db.approvalRules,
    );
    if (!route.length)
      throw new ApiError("No approver is set up for tax payments.", "invalid");
    const createdAt = nowIso();
    const steps = route.map((role, i) => ({
      id: newId("apr"),
      createdAt,
      subject: { type: "tax-return" as const, id: paye.id, ref: paye.ref },
      title: `${label(period)} payment`,
      amount: v.amount,
      departmentId: "finance" as const,
      requesterId: user.id,
      step: i + 1,
      approverRole: role,
      decision: "pending" as const,
      dueAt: `${addDays(today(), 1)}T17:00:00+02:00`,
      ...(i === 0 && note?.trim() && { comment: note.trim() }),
    }));
    const first = db.users.find(
      (u) => u.role === route[0] && u.status === "active",
    );
    const n: Notification | undefined = first && {
      id: newId("ntf"),
      createdAt,
      userId: first.id,
      type: "approval",
      module: "compliance",
      title: `${label(period)} needs your approval`,
      body: `${fmt(v.amount)} RWF to RRA and RSSB`,
      href: `/taxes/paye/${period}`,
    };
    mutate((d) => ({
      approvals: [...d.approvals, ...steps],
      ...(n && { notifications: [...d.notifications, n] }),
    }));
    audit({
      action: "update",
      entity: { type: "tax-return", id: paye.id },
      entityRef: paye.ref,
      summary: `Sent ${label(period)} payment (${fmt(v.amount)} RWF) for approval`,
      module: "taxes",
    });
    return { approver: first?.name ?? ROLE_LABELS[route[0]!], route };
  });

export type PayeFileInput = {
  reference: string;
  filedAt: string;
  ackFile: string;
};
export function payeFileErrors(
  i: PayeFileInput,
  asOf = today(),
): Partial<Record<keyof PayeFileInput, string>> {
  const e: Partial<Record<keyof PayeFileInput, string>> = {};
  if (!i.reference.trim()) e.reference = "Enter the RRA reference";
  if (!i.filedAt) e.filedAt = "Enter the filed date";
  else if (i.filedAt > asOf) e.filedAt = "Filed date can't be in the future";
  if (!i.ackFile) e.ackFile = "Attach the acknowledgement";
  return e;
}

/** Files PAYE and RSSB together: amounts frozen from the worksheet, acknowledgement stored. */
export const markPayeFiled = (period: string, input: PayeFileInput) =>
  request(() => {
    authorize("taxes", "edit");
    const db = getDb();
    const v = payeReturnView(db, period);
    const { paye, rssb } = returnsOf(period);
    if (paye.status !== "draft" || rssb.status !== "draft")
      throw new ApiError(`${label(period)} is already filed.`, "conflict");
    if (!v.rows.length)
      throw new ApiError("There are no employees on this return.", "invalid");
    const first = Object.values(payeFileErrors(input))[0];
    if (first) throw new ApiError(`${first}.`, "invalid");
    const ack = input.reference.trim();
    const filed = (r: TaxReturn, amount: number): TaxReturn => ({
      ...r,
      status: "filed",
      filedAt: input.filedAt,
      filedAmount: amount,
      acknowledgement: ack,
    });
    mutate((d) => ({
      taxReturns: d.taxReturns.map((x) =>
        x.id === paye.id
          ? filed(x, v.totals.paye)
          : x.id === rssb.id
            ? filed(x, v.totals.rssbTotal)
            : x,
      ),
      documents: [
        ...d.documents,
        doc(
          paye,
          input.ackFile || `RRA acknowledgement – ${label(period)}.pdf`,
        ),
      ],
    }));
    audit({
      action: "file",
      entity: { type: "tax-return", id: paye.id },
      entityRef: paye.ref,
      summary: `Filed ${label(period)} · ref ${ack} (PAYE ${fmt(v.totals.paye)} + RSSB ${fmt(v.totals.rssbTotal)} RWF)`,
      module: "taxes",
      diff: { status: ["draft", "filed"] },
    });
    return { reference: ack };
  });

/**
 * Pays RRA (PAYE) and RSSB as two payments from one account. Needs the return filed, and either
 * the payer's own limit (finance manager / CEO) or an approved `tax-return` approval.
 */
export const payPayeReturn = (period: string, accountId: string) =>
  request(() => {
    const user = authorize("taxes", "edit");
    const db = getDb();
    const v = payeReturnView(db, period);
    const { paye, rssb } = returnsOf(period);
    if (paye.status === "paid" && rssb.status === "paid")
      throw new ApiError(`${label(period)} is already paid.`, "conflict");
    if (paye.status === "draft" || rssb.status === "draft")
      throw new ApiError("File the return before paying it.", "conflict");
    if (!canPayDirect(user.role, v.amount) && v.approval.state !== "approved")
      throw new ApiError(
        v.approval.state === "pending"
          ? "This payment is still waiting for approval."
          : "This is above your limit. Send it for approval.",
        "forbidden",
      );
    const acc =
      db.accounts.find((a) => a.id === accountId) ?? notFound("Account");
    if (v.amount > accountBalance(db, accountId))
      throw new ApiError(
        `Not enough in ${acc.name} — choose another account.`,
        "invalid",
      );
    const date = today();
    if (isLocked(db, date))
      throw new ApiError("Today's period is locked.", "conflict");
    let ref = nextRef(db.transactions, "TX", "2026", 6);
    const tx = (r: TaxReturn, amount: number): Transaction => {
      const t: Transaction = {
        id: newId("tx"),
        ref,
        createdAt: nowIso(),
        createdBy: user.id,
        date,
        amount,
        direction: "out",
        accountId,
        ledgerCode: r.type === "rssb" ? LEDGER.rssb : LEDGER.paye,
        departmentId: "finance",
        method: "bank",
        description: `${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)} payment`,
        counterparty: r.type === "rssb" ? "RSSB" : "Rwanda Revenue Authority",
        reference: r.acknowledgement ?? r.ref,
        status: "cleared",
        source: { type: "tax-return", id: r.id },
      };
      ref = ref.replace(/(\d+)$/, (n) =>
        String(Number(n) + 1).padStart(n.length, "0"),
      );
      return t;
    };
    const txs = [
      paye.status !== "paid" ? tx(paye, v.payeAmount) : undefined,
      rssb.status !== "paid" ? tx(rssb, v.rssbAmount) : undefined,
    ].filter((t): t is Transaction => !!t && t.amount > 0);
    const paid = (r: TaxReturn): TaxReturn => ({
      ...r,
      status: "paid",
      paidAt: date,
      transactionId:
        txs.find((t) => t.source?.id === r.id)?.id ?? r.transactionId,
    });
    mutate((d) => ({
      taxReturns: d.taxReturns.map((x) =>
        x.id === paye.id || x.id === rssb.id ? paid(x) : x,
      ),
      transactions: [...d.transactions, ...txs],
      documents: [
        ...d.documents,
        doc(paye, `Payment receipt – ${label(period)}.pdf`),
      ],
    }));
    audit({
      action: "pay",
      entity: { type: "tax-return", id: paye.id },
      entityRef: paye.ref,
      summary: `Paid ${label(period)} · ${fmt(v.amount)} RWF to RRA and RSSB from ${acc.name}`,
      module: "taxes",
      diff: { status: ["filed", "paid"] },
    });
    return { amount: v.amount, account: acc.name };
  });

/** Stores the employee's RSSB number on this and later payroll lines. */
export const updateEmployeeRssb = (userId: string, rssbNumber: string) =>
  request(() => {
    authorize("taxes", "edit");
    const n = rssbNumber.replace(/\s/g, "").toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(n))
      throw new ApiError("RSSB numbers are 6–12 letters or digits.", "invalid");
    const name = getDb().users.find((u) => u.id === userId)?.name ?? "Employee";
    mutate((d) => ({
      payrollLines: d.payrollLines.map((l) =>
        l.userId === userId ? { ...l, rssbNumber: n } : l,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "payroll", id: userId },
      entityRef: name,
      summary: `Added RSSB number for ${name}`,
      module: "taxes",
    });
  });

/* ───────────── WHT (S61-b) ───────────── */

export const getWhtReturn = (period: string) =>
  request(() => {
    authorize("taxes", "view");
    const db = getDb();
    const taxReturn =
      db.taxReturns.find((r) => r.type === "wht" && r.period === period) ??
      notFound(`WHT return for ${taxPeriodLabel(period)}`);
    const lines = whtLines(db, period);
    const total = lines.reduce((s, l) => s + l.withheld, 0);
    return {
      taxReturn,
      lines,
      total,
      amount: taxReturn.filedAmount ?? total,
      gross: lines.reduce((s, l) => s + l.gross, 0),
      missingTin: lines.filter((l) => !l.tin),
      company: db.company,
      documents: db.documents.filter(
        (d) => d.link?.type === "tax-return" && d.link.id === taxReturn.id,
      ),
      certificates: db.documents.filter(
        (d) =>
          d.name.startsWith("WHT certificate") &&
          lines.some((l) => d.link?.type === "bill" && d.link.id === l.id),
      ),
      history: db.auditEvents
        .filter(
          (e) => e.entity.type === "tax-return" && e.entity.id === taxReturn.id,
        )
        .sort((a, b) => b.at.localeCompare(a.at)),
    };
  });

/** Issues the WHT certificate for one supplier payment (needs the supplier's TIN). */
export const issueWhtCertificate = (billId: string) =>
  request(() => {
    authorize("taxes", "edit");
    const db = getDb();
    const b = db.bills.find((x) => x.id === billId) ?? notFound("Bill");
    const line = b.paidAt
      ? whtLines(db, b.paidAt.slice(0, 7)).find((l) => l.id === billId)
      : undefined;
    if (!line)
      throw new ApiError("Nothing was withheld on this payment.", "invalid");
    if (!line.tin)
      throw new ApiError(
        `${b.supplierName} has no TIN — the certificate can't be issued.`,
        "invalid",
      );
    if (line.certificateId) return { id: line.certificateId, existing: true };
    const me = actor();
    const d: Document = {
      id: newId("doc"),
      createdAt: nowIso(),
      createdBy: me.id,
      name: `WHT certificate – ${b.supplierName} – ${b.ref}.pdf`,
      folder: "tax",
      mime: "application/pdf",
      sizeBytes: 96_000,
      version: 1,
      uploaderId: me.id,
      uploadedAt: nowIso(),
      link: { type: "bill", id: b.id },
      locked: true,
      confidential: false,
    };
    mutate((x) => ({ documents: [...x.documents, d] }));
    audit({
      action: "create",
      entity: { type: "bill", id: b.id },
      entityRef: b.ref,
      summary: `Issued WHT certificate to ${b.supplierName} (${fmt(line.withheld)} RWF)`,
      module: "taxes",
    });
    return { id: d.id, existing: false };
  });
