import type {
  Approval,
  Contract,
  Document,
  TaxReturn,
  Transaction,
} from "../../domain/index.ts";
import { check } from "../../domain/permissions.ts";
import { resolveApprovalRoute } from "../../domain/rules.ts";
import {
  addDays,
  addMonths,
  nowIso,
  periodOf,
  today,
} from "../clock.ts";
import { getDb, insert, mutate, nextRef, update } from "../db.ts";
import { LEDGER } from "../seed/ledger.ts";
import { accountBalance } from "../selectors/finance.ts";
import { isLocked } from "../selectors/finance-views.ts";
import {
  CONTRACT_TYPE_LABEL,
  contractKpis,
  contractMonthly,
  contractPayments,
  contractState,
  TAX_LABEL,
  taxEstimate,
  taxPeriodLabel,
  taxReturnAmount,
  taxRows,
  taxState,
  vatWorksheet,
} from "../selectors/compliance.ts";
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

/* ───────────── Taxes (S48) ───────────── */

export const listTaxReturns = () =>
  request(() => {
    authorize("taxes", "view");
    const db = getDb();
    return db.taxReturns
      .map((r) => ({
        taxReturn: r,
        amount: taxReturnAmount(db, r),
        state: taxState(r),
      }))
      .sort((a, b) => a.taxReturn.dueDate.localeCompare(b.taxReturn.dueDate));
  });

/** Register rows (with estimates), obligations and the current-month VAT figure for the hub. */
export const getTaxesHub = () =>
  request(() => {
    authorize("taxes", "view");
    const db = getDb();
    const month = periodOf(today());
    const vat = vatWorksheet(db, month).totals;
    return {
      rows: taxRows(db),
      obligations: db.taxObligations,
      company: db.company,
      vat: { period: month, ...vat },
    };
  });

/** Everything the VAT return page needs for one month. */
export const getVatReturn = (period: string) =>
  request(() => {
    authorize("taxes", "view");
    const db = getDb();
    const taxReturn =
      db.taxReturns.find((r) => r.type === "vat" && r.period === period) ??
      notFound(`VAT return for ${taxPeriodLabel(period)}`);
    const prevPeriod = periodOf(addMonths(`${period}-01`, -1));
    const close = db.monthCloses.find((m) => m.period === period);
    const recon = db.reconciliations.filter((r) => r.period === period);
    const sheet = vatWorksheet(db, period);
    const issued = db.invoices.filter(
      (i) =>
        (i.status === "issued" || i.status === "paid") &&
        periodOf(i.issueDate) === period,
    );
    return {
      taxReturn,
      state: taxState(taxReturn),
      amount: taxEstimate(db, taxReturn).amount,
      sheet,
      previous: {
        period: prevPeriod,
        totals: vatWorksheet(db, prevPeriod).totals,
      },
      locked: isLocked(db, `${period}-01`),
      closeStatus: close?.status ?? "open",
      reconciled:
        recon.length > 0 && recon.every((r) => r.status === "reconciled"),
      invoicesWithoutEbm: issued.filter((i) => !i.ebmNumber).length,
      invoices: issued.length,
      ackDocument: db.documents.find(
        (d) => d.link?.type === "tax-return" && d.link.id === taxReturn.id,
      ),
      history: db.auditEvents
        .filter(
          (e) => e.entity.type === "tax-return" && e.entity.id === taxReturn.id,
        )
        .sort((a, b) => b.at.localeCompare(a.at)),
      company: db.company,
    };
  });

/** VAT only: marks the return ready to file. The month must be locked so the figures can't move. */
export const markVatReady = (id: string) =>
  request(() => {
    authorize("taxes", "edit");
    const db = getDb();
    const r = db.taxReturns.find((x) => x.id === id) ?? notFound("Tax return");
    if (r.status !== "draft")
      throw new ApiError(
        `${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)} is already ${r.status}.`,
        "conflict",
      );
    if (!isLocked(db, `${r.period}-01`))
      throw new ApiError(
        `Lock ${taxPeriodLabel(r.period)} first so the figures can't change.`,
        "conflict",
      );
    update("taxReturns", id, { readyAt: today() });
    audit({
      action: "update",
      entity: { type: "tax-return", id },
      entityRef: r.ref,
      summary: `Marked ${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)} ready to file`,
    });
  });

export type FileReturnInput = {
  id: string;
  filedAt: string;
  reference: string;
  amount: number;
  /** Acknowledgement PDF name (the upload itself is mocked). */
  ackFile: string;
  paidNow: boolean;
  accountId?: string;
  note?: string;
};

/** Field errors for the "Mark filed" form; empty when valid. */
export function fileReturnErrors(
  i: FileReturnInput,
  expected: number | undefined,
  asOf = today(),
): Partial<Record<keyof FileReturnInput, string>> {
  const e: Partial<Record<keyof FileReturnInput, string>> = {};
  if (!i.reference.trim()) e.reference = "Enter the RRA acknowledgement number";
  if (!i.filedAt) e.filedAt = "Enter the filed date";
  else if (i.filedAt > asOf) e.filedAt = "Filed date can't be in the future";
  if (!i.ackFile) e.ackFile = "Attach the acknowledgement PDF";
  if (!Number.isInteger(i.amount) || i.amount < 0)
    e.amount = "Enter the amount declared";
  else if (expected !== undefined && i.amount !== expected && !i.note?.trim())
    e.note = `Amount differs from the worksheet by ${fmt(Math.abs(i.amount - expected))} — add a note`;
  if (i.paidNow && !i.accountId)
    e.accountId = "Pick the account it was paid from";
  return e;
}

const LEDGER_OF: Record<TaxReturn["type"], string> = {
  vat: LEDGER.vat,
  paye: LEDGER.paye,
  wht: LEDGER.wht,
  rssb: LEDGER.rssb,
  "cit-prepayment": LEDGER.cit,
  cit: LEDGER.cit,
};

function payTx(
  r: TaxReturn,
  amount: number,
  accountId: string,
  date: string,
): Transaction {
  const db = getDb();
  const acc =
    db.accounts.find((a) => a.id === accountId) ?? notFound("Account");
  if (amount > accountBalance(db, accountId))
    throw new ApiError(
      `${acc.name} has only ${fmt(accountBalance(db, accountId))} RWF. Pick another account.`,
      "invalid",
    );
  if (isLocked(db, date))
    throw new ApiError(
      `${taxPeriodLabel(periodOf(date))} is locked. Use today's date.`,
      "conflict",
    );
  return {
    id: newId("tx"),
    ref: nextRef(db.transactions, "TX", "2026", 6),
    createdAt: nowIso(),
    createdBy: actor().id,
    date,
    amount,
    direction: "out",
    accountId,
    ledgerCode: LEDGER_OF[r.type],
    departmentId: "finance",
    method: "bank",
    description: `${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)} payment`,
    counterparty: r.type === "rssb" ? "RSSB" : "Rwanda Revenue Authority",
    reference: r.acknowledgement ?? r.ref,
    status: "cleared",
    source: { type: "tax-return", id: r.id },
  };
}

function ackDoc(
  r: TaxReturn,
  name: string,
  kind: "acknowledgement" | "payment receipt",
): Document {
  const me = actor();
  return {
    id: newId("doc"),
    createdAt: nowIso(),
    createdBy: me.id,
    name:
      name ||
      `RRA ${kind} – ${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)}.pdf`,
    folder: "tax",
    mime: "application/pdf",
    sizeBytes: 184_000,
    version: 1,
    uploaderId: me.id,
    uploadedAt: nowIso(),
    link: { type: "tax-return", id: r.id },
    locked: true,
    confidential: false,
  };
}

/** Records a return filed on the RRA portal: freezes the amount, stores the acknowledgement, optionally books the payment. */
export const markTaxFiled = (input: FileReturnInput) =>
  request(() => {
    authorize("taxes", "edit");
    const db = getDb();
    const r =
      db.taxReturns.find((x) => x.id === input.id) ?? notFound("Tax return");
    if (r.status !== "draft")
      throw new ApiError(
        `${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)} is already ${r.status}.`,
        "conflict",
      );
    const errors = fileReturnErrors(input, taxReturnAmount(db, r));
    const first = Object.values(errors)[0];
    if (first) throw new ApiError(`${first}.`, "invalid");
    const filed: TaxReturn = {
      ...r,
      status: "filed",
      filedAt: input.filedAt,
      filedAmount: input.amount,
      acknowledgement: input.reference.trim(),
      ...(input.note?.trim() && { note: input.note.trim() }),
    };
    const tx =
      input.paidNow && input.amount > 0
        ? payTx(filed, input.amount, input.accountId!, today())
        : undefined;
    const final: TaxReturn = input.paidNow
      ? {
          ...filed,
          status: "paid",
          paidAt: today(),
          ...(tx && { transactionId: tx.id }),
        }
      : filed;
    mutate((d) => ({
      taxReturns: d.taxReturns.map((x) => (x.id === r.id ? final : x)),
      documents: [...d.documents, ackDoc(r, input.ackFile, "acknowledgement")],
      ...(tx && { transactions: [...d.transactions, tx] }),
    }));
    audit({
      action: "update",
      entity: { type: "tax-return", id: r.id },
      entityRef: r.ref,
      summary: `Filed ${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)} (${fmt(input.amount)} RWF)${input.paidNow ? " and paid" : ""}`,
      diff: { status: ["draft", final.status] },
    });
    return final;
  });

/** Pays a filed return from a bank account and attaches the receipt. */
export const payTaxReturn = (
  id: string,
  accountId: string,
  receiptFile: string,
) =>
  request(() => {
    authorize("taxes", "edit");
    const r =
      getDb().taxReturns.find((x) => x.id === id) ?? notFound("Tax return");
    if (r.status !== "filed")
      throw new ApiError(
        r.status === "paid"
          ? "This return is already paid."
          : "File the return before paying it.",
        "conflict",
      );
    if (!receiptFile)
      throw new ApiError("Attach the payment receipt.", "invalid");
    const tx = r.filedAmount
      ? payTx(r, r.filedAmount, accountId, today())
      : undefined;
    mutate((d) => ({
      taxReturns: d.taxReturns.map((x) =>
        x.id === id
          ? {
              ...x,
              status: "paid" as const,
              paidAt: today(),
              ...(tx && { transactionId: tx.id }),
            }
          : x,
      ),
      documents: [...d.documents, ackDoc(r, receiptFile, "payment receipt")],
      ...(tx && { transactions: [...d.transactions, tx] }),
    }));
    audit({
      action: "update",
      entity: { type: "tax-return", id },
      entityRef: r.ref,
      summary: `Paid ${TAX_LABEL[r.type]} ${taxPeriodLabel(r.period)}`,
      diff: { status: ["filed", "paid"] },
    });
  });

/** Logs an EBM receipt request to the suppliers behind excluded receipts. */
export const askSuppliersForEbm = (vendors: string[], message: string) =>
  request(() => {
    authorize("taxes", "edit");
    if (!vendors.length) throw new ApiError("No suppliers to ask.", "invalid");
    if (!message.trim())
      throw new ApiError("Write a short message.", "invalid");
    audit({
      action: "update",
      entity: { type: "tax-return", id: "ebm-requests" },
      entityRef: "EBM",
      summary: `Asked ${vendors.length} supplier${vendors.length === 1 ? "" : "s"} for EBM receipts`,
      diff: { comment: [null, message.trim()] },
    });
    return vendors.length;
  });

/* ───────────── Contracts (S50 / S51) ───────────── */

const visible = (c: Contract) => {
  const user = actor();
  if (c.confidential && user.role !== "ceo" && user.role !== "finance-manager")
    return false;
  return check(user, "contracts", "view", { department: c.departmentId }).ok;
};

export const listContracts = () =>
  request(() => {
    const user = authorize("contracts", "view");
    const db = getDb();
    const rows = db.contracts
      .filter(visible)
      .map((c) => ({
        contract: c,
        state: contractState(c),
        monthly: contractMonthly(c),
        owner: db.users.find((u) => u.id === c.ownerId),
      }));
    const live = rows.filter((r) => !r.contract.archivedAt);
    const scope = check(user, "contracts", "view").ok
      ? undefined
      : user.department;
    return {
      rows,
      kpis: contractKpis(live.map((r) => r.state)),
      scope,
      users: db.users.filter((u) => u.status === "active"),
    };
  });

export const getContract = (ref: string) =>
  request(() => {
    authorize("contracts", "view");
    const db = getDb();
    const contract =
      db.contracts.find((c) => c.ref === ref) ?? notFound(`Contract ${ref}`);
    if (!visible(contract))
      throw new ApiError(
        `This contract belongs to ${db.departments.find((d) => d.id === contract.departmentId)?.name ?? "another department"}.`,
        "forbidden",
      );
    const link = contract.parties.find((p) => p.link)?.link;
    const budget =
      db.budgets.find(
        (b) =>
          b.departmentId === contract.departmentId &&
          b.fiscalYear ===
            Number((contract.end ?? today()).slice(0, 4)) +
              (contract.end && contract.end.slice(5) > "06" ? 1 : 0),
      ) ?? db.budgets.find((b) => b.departmentId === contract.departmentId);
    return {
      contract,
      state: contractState(contract),
      monthly: contractMonthly(contract),
      owner: db.users.find((u) => u.id === contract.ownerId),
      payments: contractPayments(db, contract),
      documents: db.documents
        .filter((d) => d.link?.type === "contract" && d.link.id === contract.id)
        .sort((a, b) => b.version - a.version),
      renewal: contract.renewedById
        ? db.contracts.find((c) => c.id === contract.renewedById)
        : undefined,
      previous: contract.renewalOfId
        ? db.contracts.find((c) => c.id === contract.renewalOfId)
        : undefined,
      budget: budget && {
        fiscalYear: budget.fiscalYear,
        total: budget.lines.reduce((s, l) => s + l.amount, 0),
      },
      link,
      linkName: link ? linkName(link) : undefined,
      department:
        db.departments.find((d) => d.id === contract.departmentId)?.name ??
        contract.departmentId,
      history: db.auditEvents
        .filter(
          (e) => e.entity.type === "contract" && e.entity.id === contract.id,
        )
        .sort((a, b) => b.at.localeCompare(a.at)),
      users: db.users.filter((u) => u.status === "active"),
    };
  });

function linkName(l: {
  type: string;
  id: string;
}): { label: string; href: string } | undefined {
  const db = getDb();
  if (l.type === "lease") {
    const lease = db.leases.find((x) => x.id === l.id);
    return (
      lease && {
        label: `Lease ${lease.ref}`,
        href: `/real-estate/leases/${lease.ref}`,
      }
    );
  }
  if (l.type === "landlord") {
    const x = db.landlords.find((y) => y.id === l.id);
    return (
      x && {
        label: `Landlord: ${x.name}`,
        href: `/real-estate/landlords/${x.slug}`,
      }
    );
  }
  if (l.type === "event") {
    const x = db.events.find((y) => y.id === l.id);
    return x && { label: `Event: ${x.name}`, href: `/events/${x.slug}` };
  }
  if (l.type === "supplier") {
    const x = db.suppliers.find((y) => y.id === l.id);
    return (
      x && {
        label: `Supplier: ${x.name}`,
        href: `/ecommerce/suppliers/${x.slug}`,
      }
    );
  }
  return undefined;
}

const editable = (id: string) => {
  const c = getDb().contracts.find((x) => x.id === id) ?? notFound("Contract");
  authorize("contracts", "edit", {
    department: c.departmentId,
    ownerId: c.ownerId,
  });
  return c;
};

export const archiveContract = (id: string) =>
  request(() => {
    const c = editable(id);
    if (c.archivedAt)
      throw new ApiError(`${c.ref} is already archived.`, "conflict");
    update("contracts", id, { archivedAt: nowIso() });
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Archived ${c.ref}`,
    });
  });
export const restoreContract = (id: string) =>
  request(() => {
    const c = editable(id);
    update("contracts", id, { archivedAt: undefined });
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Restored ${c.ref}`,
    });
  });

export const changeContractOwner = (id: string, ownerId: string) =>
  request(() => {
    const c = editable(id);
    const u = getDb().users.find((x) => x.id === ownerId) ?? notFound("Person");
    if (u.id === c.ownerId)
      throw new ApiError(`${u.name} already owns ${c.ref}.`, "invalid");
    update("contracts", id, { ownerId });
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Owner changed to ${u.name}`,
      diff: { ownerId: [c.ownerId, ownerId] },
    });
    return u.name;
  });

/** Decision not to renew: party is told `noticeDays` before the end. */
export const letContractEnd = (id: string, reason: string) =>
  request(() => {
    const c = editable(id);
    if (!c.end) throw new ApiError("This contract has no end date.", "invalid");
    if (c.endingDecidedAt)
      throw new ApiError(`${c.ref} is already set to end.`, "conflict");
    update("contracts", id, {
      endingDecidedAt: today(),
      endingReason: reason.trim() || undefined,
      autoRenew: false,
    });
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Decided to let ${c.ref} end on ${c.end}`,
      ...(reason.trim() && { diff: { comment: [null, reason.trim()] } }),
    });
  });
export const undoLetEnd = (id: string) =>
  request(() => {
    const c = editable(id);
    update("contracts", id, {
      endingDecidedAt: undefined,
      endingReason: undefined,
    });
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Reversed the decision to let ${c.ref} end`,
    });
  });

export type RenewalInput = { monthly: number; start: string; months: number };
/** Field errors for the renewal form. */
export function renewalErrors(
  i: RenewalInput,
  current: Pick<Contract, "end">,
): Partial<Record<keyof RenewalInput, string>> {
  const e: Partial<Record<keyof RenewalInput, string>> = {};
  if (!Number.isInteger(i.monthly) || i.monthly <= 0)
    e.monthly = "Enter the monthly price";
  if (!i.start) e.start = "Pick a start date";
  else if (current.end && i.start <= current.end)
    e.start = `Start after the current term ends (${current.end})`;
  if (!Number.isInteger(i.months) || i.months < 1 || i.months > 60)
    e.months = "Term must be 1 to 60 months";
  return e;
}

/** Creates the next-term draft from a contract (same parties and terms, new price and dates). */
export const startRenewal = (id: string, input: RenewalInput) =>
  request(() => {
    const c = editable(id);
    if (c.renewedById)
      throw new ApiError(`A renewal already exists for ${c.ref}.`, "conflict");
    const first = Object.values(renewalErrors(input, c))[0];
    if (first) throw new ApiError(`${first}.`, "invalid");
    const db = getDb();
    const year = input.start.slice(0, 4);
    const draft: Contract = {
      ...c,
      id: newId("ctr"),
      ref: nextRef(db.contracts, "CTR", year),
      createdAt: nowIso(),
      createdBy: actor().id,
      start: input.start,
      end: addDays(addMonths(input.start, input.months), -1),
      renewalDate: addDays(
        addDays(addMonths(input.start, input.months), -1),
        -c.noticeDays,
      ),
      value: input.monthly * input.months,
      status: "draft",
      renewalOfId: c.id,
      renewedById: undefined,
      archivedAt: undefined,
      endingDecidedAt: undefined,
      endingReason: undefined,
    };
    mutate((d) => ({
      contracts: [
        ...d.contracts.map((x) =>
          x.id === id
            ? { ...x, renewedById: draft.id, endingDecidedAt: undefined }
            : x,
        ),
        draft,
      ],
    }));
    audit({
      action: "create",
      entity: { type: "contract", id: draft.id },
      entityRef: draft.ref,
      summary: `Renewal of ${c.ref} drafted at ${fmt(input.monthly)} RWF / month`,
    });
    audit({
      action: "update",
      entity: { type: "contract", id: c.id },
      entityRef: c.ref,
      summary: `Renewal started — draft ${draft.ref}`,
    });
    return draft;
  });

export type ContractInput = {
  title: string;
  category: Contract["category"];
  party: string;
  departmentId: Contract["departmentId"];
  ownerId: string;
  start: string;
  end: string;
  value: number;
  paymentTerms: string;
  noticeDays: number;
  scope?: string;
};
export function contractErrors(
  i: ContractInput,
): Partial<Record<keyof ContractInput, string>> {
  const e: Partial<Record<keyof ContractInput, string>> = {};
  if (i.title.trim().length < 3) e.title = "Give the contract a title";
  if (!i.party.trim()) e.party = "Who is the other party?";
  if (!i.ownerId) e.ownerId = "Pick an owner";
  if (!i.start) e.start = "Pick a start date";
  if (i.end && i.start && i.end < i.start)
    e.end = "End date must be after the start";
  if (!Number.isInteger(i.value) || i.value < 0)
    e.value = "Enter the total value (0 for commission-only)";
  if (!i.paymentTerms.trim()) e.paymentTerms = "Describe how payment works";
  if (!Number.isInteger(i.noticeDays) || i.noticeDays < 0 || i.noticeDays > 365)
    e.noticeDays = "Notice must be 0 to 365 days";
  return e;
}

/** New contract (draft until signed). */
export const createContract = (i: ContractInput) =>
  request(() => {
    authorize("contracts", "create", { department: i.departmentId });
    const first = Object.values(contractErrors(i))[0];
    if (first) throw new ApiError(`${first}.`, "invalid");
    const db = getDb();
    const c: Contract = {
      id: newId("ctr"),
      ref: nextRef(db.contracts, "CTR"),
      createdAt: nowIso(),
      createdBy: actor().id,
      title: i.title.trim(),
      category: i.category,
      parties: [{ name: db.company.name }, { name: i.party.trim() }],
      departmentId: i.departmentId,
      ownerId: i.ownerId,
      start: i.start,
      ...(i.end && { end: i.end, renewalDate: addDays(i.end, -i.noticeDays) }),
      noticeDays: i.noticeDays,
      value: i.value,
      paymentTerms: i.paymentTerms.trim(),
      status: "draft",
      confidential: i.category === "employment",
      ...(i.scope?.trim() && { scope: i.scope.trim() }),
    };
    // Above the contract threshold the draft waits for the "contract" approval flow.
    const user = actor();
    const route = resolveApprovalRoute(
      {
        subject: "contract",
        amount: c.value,
        department: c.departmentId,
        requesterRole: user.role,
      },
      db.approvalRules,
    );
    const approvals: Approval[] = route.map((role, n) => ({
      id: newId("apr"),
      createdAt: nowIso(),
      subject: { type: "contract", id: c.id, ref: c.ref },
      title: `Contract ${c.ref}: ${c.title}`,
      amount: c.value,
      departmentId: c.departmentId,
      requesterId: user.id,
      step: n + 1,
      approverRole: role,
      decision: "pending",
      dueAt: `${addDays(today(), 2)}T17:00:00+02:00`,
    }));
    if (approvals.length) c.status = "pending-approval";
    insert("contracts", c);
    if (approvals.length)
      mutate((d) => ({ approvals: [...d.approvals, ...approvals] }));
    audit({
      action: "create",
      entity: { type: "contract", id: c.id },
      entityRef: c.ref,
      summary: `Created ${CONTRACT_TYPE_LABEL[c.category].toLowerCase()} contract ${c.ref}`,
    });
    return c;
  });

/** Every step of the contract's approval route is approved (true when it has none). */
export const contractApproved = (id: string) =>
  getDb()
    .approvals.filter(
      (a) => a.subject.type === "contract" && a.subject.id === id,
    )
    .every((a) => a.decision === "approved" || a.decision === "skipped");

/** Both sides signed: the draft becomes active (contracts above the threshold need approval first). */
export const markContractSigned = (id: string) =>
  request(() => {
    const c = editable(id);
    if (c.status !== "draft" && c.status !== "pending-approval")
      throw new ApiError(`${c.ref} is already ${c.status}.`, "conflict");
    if (c.status === "pending-approval" && !contractApproved(id))
      throw new ApiError(
        `${c.ref} is waiting for approval. It can be signed once every approver has said yes.`,
        "conflict",
      );
    update("contracts", id, { status: "active" });
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Signed by both parties`,
      diff: { status: [c.status, "active"] },
    });
  });
export const resendForSignature = (id: string) =>
  request(() => {
    const c = editable(id);
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Signature request resent to ${c.parties[c.parties.length - 1].name}`,
    });
    return c.parties[c.parties.length - 1].name;
  });

export const duplicateContract = (id: string) =>
  request(() => {
    const c = editable(id);
    const copy: Contract = {
      ...c,
      id: newId("ctr"),
      ref: nextRef(getDb().contracts, "CTR"),
      createdAt: nowIso(),
      createdBy: actor().id,
      title: `${c.title} (copy)`,
      status: "draft",
      archivedAt: undefined,
      renewalOfId: undefined,
      renewedById: undefined,
      endingDecidedAt: undefined,
      endingReason: undefined,
    };
    insert("contracts", copy);
    audit({
      action: "create",
      entity: { type: "contract", id: copy.id },
      entityRef: copy.ref,
      summary: `Duplicated from ${c.ref}`,
    });
    return copy;
  });

/** Stores a new signed copy / amendment (version bumps; old versions stay). */
export const uploadContractDocument = (
  id: string,
  fileName: string,
  sizeBytes: number,
) =>
  request(() => {
    const c = editable(id);
    const db = getDb();
    const prev = db.documents.filter(
      (d) => d.link?.type === "contract" && d.link.id === id,
    );
    const version = prev.reduce((m, d) => Math.max(m, d.version), 0) + 1;
    const me = actor();
    insert("documents", {
      id: newId("doc"),
      createdAt: nowIso(),
      createdBy: me.id,
      name: fileName,
      folder: "contracts",
      mime: "application/pdf",
      sizeBytes: Math.max(1, sizeBytes),
      version,
      uploaderId: me.id,
      uploadedAt: nowIso(),
      link: { type: "contract", id },
      locked: c.status === "active",
      confidential: c.confidential,
    });
    audit({
      action: "update",
      entity: { type: "contract", id },
      entityRef: c.ref,
      summary: `Uploaded ${fileName} (v${version})`,
    });
    return version;
  });

export const listDocuments = (folder?: string) =>
  request(
    () => (
      authorize("documents", "view"),
      getDb().documents.filter((d) => !folder || d.folder === folder)
    ),
  );
