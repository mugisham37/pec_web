"use client";

import { useOpsDb } from "@/data/api/ops-db";
import { LedgerPaymentModal } from "@/components/sections/shared/payments";

import {
  ExternalLinkIcon,
  PencilIcon,
  ReceiptIcon,
  ScaleIcon,
  UndoIcon,
  WalletIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useSession } from "@/components/auth/session";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import {
  ApprovalPathTimeline,
  BudgetImpactBar,
  type PathStep,
} from "@/components/sections/shared/approvals";
import { Button } from "@/components/ui/button";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Money } from "@/components/ui/money";
import { FileRow, KeyValueRow } from "@/components/ui/rows";
import { Textarea } from "@/components/ui/textarea";
import { operationsApi, useMutation, type ApiError } from "@/data/api";
import type { RequisitionDetail } from "@/data/api/operations";
import { today } from "@/data/clock";
import { accountBalance } from "@/data/selectors/finance";
import {
  approverFor,
  categoryLabel,
  linkLabel,
  receiptsDueOn,
  routePreview,
  SHORT_ROLE,
} from "@/data/selectors/requisitions";
import type { DB } from "@/data/schema";
import type { Requisition } from "@/domain/operations";
import { ROLE_LABELS } from "@/domain/people";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ReceiptReminderButton } from "./receipts-page";

export const isFinanceRole = (role?: string) =>
  role === "finance-manager" || role === "accountant" || role === "ceo";

/** Vertical path for one requisition: submitted, each approver (with comments and skip reasons), payment, receipts. */
export function requisitionPath(db: DB, r: Requisition): PathStep[] {
  const nameOf = (id?: string) =>
    id ? db.users.find((u) => u.id === id)?.name : undefined;
  const steps = db.approvals
    .filter((a) => a.subject.id === r.id && a.subject.type === "requisition")
    .sort((a, b) => a.step - b.step);
  const out: PathStep[] = [];
  if (r.submittedAt)
    out.push({
      id: "sub",
      who: `Submitted · ${nameOf(r.requesterId) ?? "Requester"}`,
      state: "done",
      word: null,
      at: r.submittedAt,
    });
  else
    out.push({
      id: "sub",
      who: `Draft · ${nameOf(r.requesterId) ?? "Requester"}`,
      state: "current",
    });
  // Ladder roles that never got a step, with the reason (fixes "Manager skipped" without a why).
  const requester = db.users.find((u) => u.id === r.requesterId);
  if (r.submittedAt) {
    const pv = routePreview(db, {
      subject: "requisition",
      amount: r.items.reduce((s, i) => s + i.qty * i.unitPrice, 0),
      department: r.departmentId,
      category: r.category,
      requesterRole: requester?.role,
    });
    for (const n of pv.notNeeded.filter(
      (x) =>
        x.role === "department-manager" &&
        !steps.some((s) => s.approverRole === x.role),
    ))
      out.push({
        id: `nn-${n.role}`,
        who: `${SHORT_ROLE[n.role]} step · ${n.reason.replace(/^Skipped · /, "").replace("you can't", "the requester can't")}`,
        state: "skipped",
      });
  }
  const firstOpen = steps.find((a) => a.decision === "pending");
  for (const a of steps) {
    const person =
      nameOf(a.approverId) ??
      approverFor(db, a.approverRole, r.departmentId)?.name;
    out.push({
      id: a.id,
      who: `${SHORT_ROLE[a.approverRole] ?? ROLE_LABELS[a.approverRole]}${person ? ` · ${person}` : ""}`,
      state:
        a.decision === "approved"
          ? "done"
          : a.decision === "rejected"
            ? "rejected"
            : a.decision === "changes-requested"
              ? "changes"
              : a.decision === "skipped"
                ? "skipped"
                : r.status === "pending-approval" && a === firstOpen
                  ? "current"
                  : "upcoming",
      at: a.decidedAt,
      comment: a.comment,
    });
  }
  if (
    r.status !== "rejected" &&
    r.status !== "cancelled" &&
    r.status !== "draft"
  ) {
    const fin = approverFor(db, "finance-manager", r.departmentId);
    out.push({
      id: "pay",
      who: `Payment · ${fin?.name ?? "Finance"}`,
      state: r.payment
        ? "done"
        : r.status === "approved"
          ? "current"
          : "upcoming",
      at: r.payment?.paidAt,
    });
    out.push({
      id: "rcpt",
      who: `Receipts · ${requester?.name ?? "Requester"}`,
      state:
        r.status === "reconciled"
          ? "done"
          : r.status === "paid" || r.status === "receipts-submitted"
            ? "current"
            : "upcoming",
      at: r.reconcile?.completedAt,
    });
  }
  return out;
}

/** Everything about one requisition: path, details, budget, items, files, receipts state. Panel (S33) and full page. */
export function RequisitionBody({
  d,
  className,
}: {
  d: RequisitionDetail;
  className?: string;
}) {
  const db = useOpsDb("requisition", d.requisition.id);
  const r = d.requisition;
  const link = linkLabel(db, r.link);
  const requester = d.row.requester;
  const due = receiptsDueOn(r);
  const asker = r.infoRequest
    ? db.users.find((u) => u.id === r.infoRequest!.byId)?.name
    : undefined;
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <p className="text-sm text-ink-4">
        {requester?.name ?? "—"} ·{" "}
        {r.submittedAt
          ? `submitted ${formatDate(r.submittedAt, "short")}`
          : "not submitted"}{" "}
        · needed by {formatDate(r.neededBy, "short")}
      </p>
      {r.infoRequest &&
      (r.status === "changes-requested" || r.status === "paid") ? (
        <Banner tone="warning">
          <strong>{asker ?? "Finance"}</strong> asked: “{r.infoRequest.message}”
        </Banner>
      ) : null}
      <section aria-label="Approval path">
        <ApprovalPathTimeline steps={requisitionPath(db, r)} />
      </section>
      <dl className="flex flex-col divide-y divide-divider rounded-card border border-line px-4">
        <KeyValueRow label="Category">
          {categoryLabel(r.category) || "—"}
        </KeyValueRow>
        <KeyValueRow label="Payee">
          <span className="text-right">
            {r.payee.name || "—"}
            {r.payee.bank || r.payee.accountMasked ? (
              <span className="block text-xs text-ink-4">
                {[
                  r.payee.bank,
                  r.payee.accountMasked,
                  r.payee.tin && `TIN ${r.payee.tin}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
          </span>
        </KeyValueRow>
        {r.payMethod ? (
          <KeyValueRow label="Pay by">
            {r.payMethod === "bank"
              ? "Bank transfer"
              : r.payMethod === "momo"
                ? "MoMo"
                : "Cash advance"}
          </KeyValueRow>
        ) : null}
        {link ? (
          <KeyValueRow label="Linked">
            <Link
              href={link.href}
              className="font-medium text-brand-ink underline-offset-2 hover:underline"
            >
              {link.label}
            </Link>
          </KeyValueRow>
        ) : null}
        {r.route ? (
          <KeyValueRow label="Routed by">{`Rule “${r.route.ruleName}” · v${r.route.version}`}</KeyValueRow>
        ) : null}
        {r.payment ? (
          <KeyValueRow label="Paid">
            {formatDate(r.payment.paidAt, "medium")} ·{" "}
            {db.accounts.find((a) => a.id === r.payment!.accountId)?.name}
          </KeyValueRow>
        ) : null}
        {r.status === "paid" && due ? (
          <KeyValueRow label="Receipts due">
            <span className={cn(due < today() && "font-medium text-danger")}>
              {formatDate(due, "medium")}
            </span>
          </KeyValueRow>
        ) : null}
      </dl>
      {d.budget ? (
        <section className="rounded-card border border-line p-4">
          <BudgetImpactBar
            label={`Budget ${d.budget.label}`}
            budget={d.budget.budget}
            spent={d.budget.spent}
            committed={d.budget.committed}
            request={r.payment ? 0 : d.total}
          />
        </section>
      ) : (
        <Callout tone="info">
          No budget line for this category — Finance will assign one.
        </Callout>
      )}
      <section>
        <h3 className="mb-2 text-sm font-semibold">Items</h3>
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Items requested</caption>
            <thead className="bg-subtle text-xs text-ink-4">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Item</th>
                <th className="px-3 py-2 text-right font-medium">Qty</th>
                <th className="px-3 py-2 text-right font-medium">Unit price</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {r.items.map((it, i) => (
                <tr key={i}>
                  <td className="px-3 py-2">
                    {it.description || (
                      <span className="text-ink-4">Untitled item</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {it.qty}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatRWF(it.unitPrice)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatRWF(it.qty * it.unitPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line font-semibold">
                <td className="px-3 py-2.5" colSpan={3}>
                  Total
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Money amount={d.total} unit />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        {r.purpose ? (
          <p className="mt-3 border-l-2 border-line pl-3 text-sm text-ink-3">
            “{r.purpose}”
          </p>
        ) : null}
      </section>
      {r.attachments?.length ? (
        <section>
          <h3 className="mb-1 text-sm font-semibold">Attachments</h3>
          <div className="divide-y divide-divider">
            {r.attachments.map((f) => (
              <FileRow key={f.id} name={f.name} size={f.sizeBytes} />
            ))}
          </div>
        </section>
      ) : null}
      {d.receipts.length ? (
        <section>
          <h3 className="mb-1 text-sm font-semibold">Receipts</h3>
          <ul className="divide-y divide-divider text-sm">
            {d.receipts.map((x) => (
              <li
                key={x.id}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span className="min-w-0 truncate">{x.vendor}</span>
                <span className="flex items-center gap-2">
                  <Money amount={x.amount} />
                  <Chip
                    tone={
                      x.status === "accepted"
                        ? "success"
                        : x.status === "rejected"
                          ? "danger"
                          : "neutral"
                    }
                    dot
                  >
                    {x.status === "accepted"
                      ? "Accepted"
                      : x.status === "rejected"
                        ? "Rejected"
                        : "To check"}
                  </Chip>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {r.status === "approved" ? (
        <Callout tone="info">
          Paying records the money out. The expense is booked when receipts are
          added and reconciled.
        </Callout>
      ) : null}
    </div>
  );
}

export function RequisitionTags({ r }: { r: Requisition }) {
  return <DepartmentChip department={r.departmentId} />;
}

/**
 * Footer actions for a requisition, by status and role: Record payment (Finance), Return / ask
 * info, Upload receipts (requester), Check receipts (Finance), Continue editing / Cancel (requester).
 */
export function RequisitionActions({
  d,
  onOpenFull,
}: {
  d: RequisitionDetail;
  onOpenFull?: () => void;
}) {
  const { user } = useSession();
  const router = useRouter();
  const r = d.requisition;
  const finance = isFinanceRole(user?.role);
  const mine = user?.id === r.requesterId;
  const [pay, setPay] = useState(false);
  const [ret, setRet] = useState(false);
  const [cancel, setCancel] = useState(false);
  const cancelM = useMutation(operationsApi.cancelRequisition);
  const myStep = d.approvals.find(
    (a) => a.decision === "pending" && a.approverRole === user?.role,
  );
  const buttons: ReactNode[] = [];
  if (r.status === "approved" && finance) {
    buttons.push(
      <Button key="ret" variant="outline" onClick={() => setRet(true)}>
        <UndoIcon /> Return / ask info
      </Button>,
      <Button key="pay" onClick={() => setPay(true)}>
        <WalletIcon /> Record payment ·{" "}
        {formatRWF(r.approvedAmount ?? d.total, true)}
      </Button>,
    );
  } else if (
    r.status === "pending-approval" &&
    myStep &&
    user?.id !== r.requesterId
  ) {
    buttons.push(
      <Button key="rev" asChild>
        <Link href={`/approvals/requisition/${r.ref}`}>
          Review in Approvals
        </Link>
      </Button>,
    );
  } else if (r.status === "paid") {
    if (mine)
      buttons.push(
        <Button key="up" asChild>
          <Link href={`/requisitions/${r.ref}/receipts`}>
            <ReceiptIcon /> Add receipts
          </Link>
        </Button>,
      );
    else if (finance)
      buttons.push(
        <ReceiptReminderButton key="rem" r={r} />,
      );
  } else if (r.status === "receipts-submitted" && finance) {
    buttons.push(
      <Button key="chk" asChild>
        <Link href={`/requisitions/${r.ref}/reconcile`}>
          <ScaleIcon /> Check receipts
        </Link>
      </Button>,
    );
  } else if (
    (r.status === "draft" || r.status === "changes-requested") &&
    mine
  ) {
    buttons.push(
      <Button key="cancel" variant="ghost" onClick={() => setCancel(true)}>
        <XIcon /> Cancel request
      </Button>,
      <Button key="edit" asChild>
        <Link href={`/requisitions/${r.ref}/edit`}>
          <PencilIcon />{" "}
          {r.status === "draft" ? "Continue editing" : "Update and resubmit"}
        </Link>
      </Button>,
    );
  } else if (r.status === "pending-approval" && mine) {
    buttons.push(
      <Button key="cancel" variant="outline" onClick={() => setCancel(true)}>
        <XIcon /> Withdraw request
      </Button>,
    );
  }
  if (onOpenFull)
    buttons.unshift(
      <Button
        key="full"
        variant="ghost"
        onClick={onOpenFull}
        className="mr-auto"
      >
        <ExternalLinkIcon /> Full page
      </Button>,
    );
  return (
    <>
      {buttons.length ? (
        <div className="flex w-full flex-wrap justify-end gap-2 max-sm:[&>*]:flex-1">
          {buttons}
        </div>
      ) : null}
      <RecordPaymentModal open={pay} onOpenChange={setPay} d={d} />
      <ReturnInfoModal open={ret} onOpenChange={setRet} r={r} />
      <ConfirmDialog
        open={cancel}
        onOpenChange={setCancel}
        title={`Cancel ${r.ref}?`}
        description="Approvers stop seeing it. You can't undo this; ask again with a new request."
        confirmLabel="Cancel request"
        danger
        loading={cancelM.pending}
        onConfirm={async () => {
          try {
            await cancelM.run(r.id);
            setCancel(false);
            notify.info(`${r.ref} cancelled`);
            router.push("/requisitions?scope=mine");
          } catch (e) {
            notify.error("Couldn't cancel.", { description: errorText(e) });
          }
        }}
      />
    </>
  );
}

/** Record payment on the shared LedgerPaymentModal: posts the money out and asks for receipts (7 days). */
export function RecordPaymentModal({
  open,
  onOpenChange,
  d,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  d: RequisitionDetail;
}) {
  const db = useOpsDb("requisition", d.requisition.id);
  const r = d.requisition;
  const amount = r.approvedAmount ?? d.total;
  const pay = useMutation(operationsApi.recordRequisitionPayment);
  const requester =
    db.users.find((u) => u.id === r.requesterId)?.name ?? "The requester";
  return (
    <LedgerPaymentModal
      open={open}
      onOpenChange={onOpenChange}
      title={`Record payment · ${r.ref}`}
      description={`${formatRWF(amount, true)} to ${r.payee.name}${r.payee.accountMasked ? ` (${r.payee.bank ?? "account"} ${r.payee.accountMasked})` : ""}. ${requester} must upload receipts within 7 days.`}
      submitLabel={`Pay ${formatRWF(amount, true)}`}
      amount={amount}
      account={db.accounts.map((a) => ({
        value: a.id,
        label: `${a.name} ${a.numberMasked} · ${formatRWF(accountBalance(db, a.id))}`,
      }))}
      defaultAccountId=""
      accountLabel="Pay from"
      method
      defaultMethod={r.payMethod ?? "bank"}
      date
      reference={{ required: true, minLength: 4, placeholder: "e.g. TRX-4471-0091" }}
      proof={{ label: "Proof of payment (optional)" }}
      onSubmit={async (p) => {
        // Balance and date are re-checked by the API; its message shows inline in the modal.
        await pay.run(r.ref, {
          accountId: p.accountId!,
          method: p.method ?? "bank",
          date: p.date ?? today(),
          reference: p.reference ?? "",
        });
        onOpenChange(false);
        notify.success(
          `${r.ref} paid · ${formatRWF(amount, true)} to ${r.payee.name}`,
          "Receipts are due in 7 days. The requester was notified.",
        );
      }}
    />
  );
}

/** Return / ask info: a required message to the requester; the request goes back to them. */
export function ReturnInfoModal({
  open,
  onOpenChange,
  r,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  r: Requisition;
}) {
  const db = useOpsDb("requisition");
  const [msg, setMsg] = useState("");
  const [touched, setTouched] = useState(false);
  const ret = useMutation(operationsApi.returnRequisition);
  const requester =
    db.users.find((u) => u.id === r.requesterId)?.name ?? "the requester";
  const error =
    msg.trim().length < 5 ? "Say what you need from the requester." : undefined;
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Return ${r.ref} for more info`}
      description={`${requester} gets your message and can update the request. Open approval steps restart after they resubmit.`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            loading={ret.pending}
            onClick={async () => {
              setTouched(true);
              if (error) return;
              try {
                const x = await ret.run(r.ref, msg);
                onOpenChange(false);
                setMsg("");
                notify.info(`Request returned to ${x.requester} for more info`);
              } catch (e) {
                notify.error("Couldn't return the request.", {
                  description: errorText(e),
                });
              }
            }}
          >
            Send back
          </Button>
        </>
      }
    >
      <FormField
        label={`Message to ${requester}`}
        htmlFor="ret-msg"
        required
        error={touched ? error : undefined}
      >
        <Textarea
          id="ret-msg"
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="e.g. Please attach the signed quote from PowerGen."
        />
      </FormField>
    </Modal>
  );
}

/** "REQ-… not found" or another load error, worded for requisitions. */
export function requisitionError(e: unknown) {
  return (e as ApiError)?.code === "not-found"
    ? "This requisition doesn't exist. It may have been discarded."
    : errorText(e);
}

export const copyLink = (path: string) => {
  void navigator.clipboard
    ?.writeText(`${window.location.origin}${path}`)
    .then(() => notify.success("Link copied"));
};
