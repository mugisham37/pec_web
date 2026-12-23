/** S64 receipts: the requester captures receipts one by one after payment, then sends them to Finance (S35). */
import type { DB } from "../db.ts";
import type {
  Notification,
  Receipt,
  Requisition,
  User,
} from "../../domain/index.ts";
import { nowIso, today } from "../clock.ts";
import { getDb, mutate } from "../db.ts";
import {
  canSaveReceipt,
  proofKindOf,
  validateReceipt,
} from "../../lib/receipt.ts";
import { simulatedReader, type ReadResult, type ReaderContext } from "../../lib/receipt-reader.ts";
import { receiptContext, receiptsView } from "../selectors/receipts.ts";
import { approverFor } from "../selectors/requisitions.ts";
import { ApiError, actor, audit, newId, notFound, request } from "./client.ts";

const money = (n: number) => `${n.toLocaleString("en-US")} RWF`;
const isFinance = (u: User) =>
  u.role === "finance-manager" || u.role === "accountant" || u.role === "ceo";
const find = (ref: string) =>
  getDb().requisitions.find((x) => x.ref === ref) ?? notFound("Requisition");

function note(
  d: DB,
  userId: string | undefined,
  n: Pick<Notification, "title" | "body" | "href">,
): Pick<DB, "notifications"> {
  if (!userId) return { notifications: d.notifications };
  return {
    notifications: [
      ...d.notifications,
      {
        id: newId("ntf"),
        createdAt: nowIso(),
        userId,
        type: "reminder",
        module: "operations",
        ...n,
      },
    ],
  };
}

/** Requester (or Finance) working receipts on a paid request. */
function worker(ref: string) {
  const user = actor();
  const r = find(ref);
  if (r.requesterId !== user.id && !isFinance(user))
    throw new ApiError(
      "Only the requester or Finance can add receipts.",
      "forbidden",
    );
  if (r.status !== "paid")
    throw new ApiError(
      r.status === "receipts-submitted"
        ? "These receipts are already with Finance."
        : "Receipts are added after payment.",
      "conflict",
    );
  return { user, r };
}

export function getReceipts(ref: string) {
  return request(() => {
    const user = actor();
    const db = getDb();
    const r = find(ref);
    if (
      r.requesterId !== user.id &&
      !isFinance(user) &&
      user.role !== "auditor"
    )
      throw new ApiError(
        "You can't see receipts for this request.",
        "forbidden",
      );
    return {
      requisition: r,
      ...receiptsView(db.receipts, r),
      receipts: db.receipts.filter(
        (x) => x.requisitionId === r.id && x.status !== "rejected",
      ),
    };
  });
}

export type ReceiptFields = {
  line: number;
  vendor: string;
  amount: number;
  date: string;
  tin?: string;
  ebm?: string;
  vat?: number;
  source: "scan" | "upload";
  readConfidence?: number;
  /** "other" = not an EBM receipt (no claimable VAT). */
  proofKind?: "ebm" | "other";
  fileName?: string;
  /** Set once per capture, so an offline replay can't save the receipt twice. */
  idempotencyKey?: string;
  /** Storage key of the photo (api mode). */
  uploadKey?: string;
};

/** Read the fields off a receipt photo (demo: simulated from the request). */
export const readReceipt = async (_ref: string, photo: Blob, ctx: ReaderContext): Promise<ReadResult & { uploadKey?: string }> =>
  simulatedReader.read(photo, ctx);

/** Save one checked receipt. Blocking checks (TIN, EBM format, duplicate EBM, total, date) throw; the first message is shown. */
export const saveReceipt = (ref: string, f: ReceiptFields, _photo?: Blob) =>
  request(() => {
    const { user, r } = worker(ref);
    const db = getDb();
    if (!r.items[f.line])
      throw new ApiError("Choose the line this receipt covers.", "invalid");
    if (!f.vendor.trim())
      throw new ApiError("Say who issued the receipt.", "invalid");
    if (!Number.isInteger(f.amount))
      throw new ApiError(
        "Receipt amount must be a whole number in RWF.",
        "invalid",
      );
    const other = f.proofKind === "other";
    const ebm = other ? undefined : f.ebm?.trim().toUpperCase() || undefined;
    const input = {
      total: f.amount,
      date: f.date,
      tin: f.tin?.replace(/\s/g, "") || undefined,
      ebm,
      vat: other ? undefined : f.vat,
    };
    const issues = validateReceipt(
      input,
      receiptContext(db.receipts, r, f.line, today()),
    );
    if (!canSaveReceipt(issues)) {
      const dup =
        ebm &&
        db.receipts.find((x) => x.ebmNumber === ebm && x.status !== "rejected");
      const on =
        dup && db.requisitions.find((x) => x.id === dup.requisitionId)?.ref;
      throw new ApiError(
        dup
          ? `This EBM number is already on ${on ?? "another receipt"}.`
          : issues.find((i) => i.blocking)!.message,
        dup ? "conflict" : "invalid",
      );
    }
    const row: Receipt = {
      id: newId("rcp"),
      createdAt: nowIso(),
      createdBy: user.id,
      requisitionId: r.id,
      amount: f.amount,
      date: f.date,
      vendor: f.vendor.trim(),
      status: "submitted",
      line: f.line,
      ...(ebm && { ebmNumber: ebm, ebm }),
      ...(input.tin && { tin: input.tin }),
      ...(!other && f.vat !== undefined && { vat: f.vat }),
      source: f.source,
      ...(f.readConfidence !== undefined && {
        readConfidence: f.readConfidence,
      }),
      proofKind: other ? "other" : proofKindOf({ ebm }),
      text: [
        f.vendor.trim(),
        ...(input.tin ? [`TIN ${input.tin}`] : []),
        f.date,
        ...(f.fileName ? [f.fileName] : []),
        `TOTAL  ${f.amount.toLocaleString("en-US")} RWF`,
        ebm ? `EBM N°: ${ebm}` : "No EBM number",
      ],
    };
    mutate((d) => ({ receipts: [...d.receipts, row] }));
    audit({
      action: "create",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Added a receipt of ${money(f.amount)} for “${r.items[f.line]!.description}”`,
    });
    return row;
  });

/** Undo / remove a receipt while the request is still with the requester. */
export const removeReceipt = (ref: string, receiptId: string) =>
  request(() => {
    const { r } = worker(ref);
    const x =
      getDb().receipts.find(
        (rc) => rc.id === receiptId && rc.requisitionId === r.id,
      ) ?? notFound("Receipt");
    mutate((d) => ({ receipts: d.receipts.filter((rc) => rc.id !== x.id) }));
    audit({
      action: "delete",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Removed a receipt of ${money(x.amount)}`,
    });
    return x;
  });

/** Requester says they sent unused cash back (MoMo / deposit ref). Finance confirms it in reconcile. */
export const declareCashReturn = (
  ref: string,
  p: { amount: number; reference: string },
) =>
  request(() => {
    const { r } = worker(ref);
    const view = receiptsView(getDb().receipts, {
      ...r,
      cashReturnDeclared: undefined,
    });
    if (!Number.isInteger(p.amount) || p.amount <= 0)
      throw new ApiError("Amount must be a whole number in RWF.", "invalid");
    if (p.amount > view.coverage.remaining)
      throw new ApiError(
        `Only ${money(view.coverage.remaining)} is left to cover.`,
        "invalid",
      );
    if (p.reference.trim().length < 4)
      throw new ApiError("Enter the MoMo or deposit reference.", "invalid");
    const patch: Requisition["cashReturnDeclared"] = {
      amount: p.amount,
      reference: p.reference.trim(),
      at: nowIso(),
    };
    mutate((d) => ({
      requisitions: d.requisitions.map((x) =>
        x.id === r.id ? { ...x, cashReturnDeclared: patch } : x,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Returned ${money(p.amount)} unused (${p.reference.trim()})`,
    });
    return patch;
  });

/** Covered (receipts + returned cash) → receipts-submitted, Finance is told. */
export const sendReceiptsToFinance = (ref: string) =>
  request(() => {
    const { user, r } = worker(ref);
    const db = getDb();
    const view = receiptsView(db.receipts, r);
    if (!view.coverage.canSend)
      throw new ApiError(`${view.hint} first.`, "conflict");
    const fm = approverFor(db, "finance-manager", r.departmentId);
    mutate((d) => ({
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              status: "receipts-submitted" as const,
              infoRequest: undefined,
            }
          : x,
      ),
      ...note(d, fm?.id, {
        title: `Receipts to check · ${r.ref}`,
        body: `${view.lines.reduce((s, l) => s + l.receipts.length, 0)} receipt(s) for ${r.title}${view.returned ? `, ${money(view.returned)} returned` : ""}.`,
        href: `/requisitions/${r.ref}/reconcile`,
      }),
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Sent receipts to Finance`,
      diff: { status: ["paid", "receipts-submitted"] },
    });
    return { to: fm?.name ?? "Finance", by: user.name };
  });

/** The one "chase a receipt" action for requisitions (Finance → requester). Optional custom message. */
export const sendReceiptReminder = (ref: string, message?: string) =>
  request(() => {
    const user = actor();
    const r = find(ref);
    if (!isFinance(user))
      throw new ApiError("Only Finance sends receipt reminders.", "forbidden");
    const requester = getDb().users.find((u) => u.id === r.requesterId);
    mutate((d) =>
      note(d, r.requesterId, {
        title: `Receipts for ${r.ref}`,
        body: message?.trim() || `Please upload the receipts for ${r.title}.`,
        href: `/requisitions/${r.ref}/receipts`,
      }),
    );
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Sent a receipt reminder to ${requester?.name}`,
    });
    return { requester: requester?.name ?? "the requester" };
  });
