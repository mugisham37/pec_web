"use client";

import { useOpsDb } from "@/data/api/ops-db";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  PlusIcon,
  ScaleIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { Tracker, type Step } from "@/components/blocks/timeline";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { BudgetImpactBar } from "@/components/sections/shared/approvals";
import { ReceiptViewer } from "@/components/sections/shared/files";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Money, MonoRef } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CheckItem } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { operationsApi, useMutation, useQuery } from "@/data/api";
import type { RequisitionDetail } from "@/data/api/operations";
import { today } from "@/data/clock";
import {
  categoryLabel,
  receiptsDueOn,
  requisitionTrack,
  type CheckState,
} from "@/data/selectors/requisitions";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RequisitionStatusChip } from "./requisition-bits";
import { isFinanceRole, requisitionError } from "./requisition-parts";
import { ReceiptReminderButton, ReceiptsWork } from "./receipts-page";

const checkState = (s: CheckState) =>
  s === "ok" ? "ok" : s === "warn" ? "warn" : "fail";

/** S35 `/requisitions/[reqRef]/reconcile`: receipts vs paid lines, cash return, book and close. Requesters upload receipts here. */
export function ReconcilePage({ reqRef }: { reqRef: string }) {
  const q = useQuery(() => operationsApi.getRequisition(reqRef), [reqRef]);
  const { user } = useSession();
  const db = useOpsDb("requisition", q.data?.requisition.id);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't open this request"
        description={requisitionError(q.error)}
        onRetry={q.retry}
        action={
          <Button asChild variant="outline">
            <Link href="/requisitions">Back to requisitions</Link>
          </Button>
        }
      />
    );
  if (!q.data) return <LinesSkeleton rows={12} />;
  const d = q.data;
  const r = d.requisition;
  const finance = isFinanceRole(user?.role);
  const mine = user?.id === r.requesterId;
  const track: Step[] = requisitionTrack(db, r)
    .filter((s) => s.state !== "skipped")
    .map((s) => ({
      label: s.label,
      meta: s.at ? formatDate(s.at, "short") : undefined,
      state: s.state === "skipped" ? "optional" : s.state,
    }));
  return (
    <div className="flex flex-col gap-5 max-md:pb-24 md:gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={`/requisitions?req=${r.ref}`}
          className="text-sm text-ink-3 hover:text-ink"
        >
          ← {r.ref}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <MonoRef value={r.ref} copy />
          <RequisitionStatusChip status={r.status} />
          <DepartmentChip department={r.departmentId} />
        </div>
        <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
          {r.title}
        </h1>
        <p className="text-sm text-ink-4">
          Requested by {d.row.requester?.name}
          {r.payment
            ? ` · paid ${formatDate(r.payment.paidAt, "short")} by ${r.payment.method === "bank" ? "bank transfer" : r.payment.method === "cash" ? "cash" : "MoMo"}`
            : ""}
          {d.transactions[0] ? (
            <>
              {" "}
              · <MonoRef value={d.transactions[0].reference} />
            </>
          ) : null}
        </p>
        <Tracker steps={track} className="mt-1" />
      </div>
      {r.status === "paid" ? (
        mine || finance ? (
          <UploadReceipts d={d} />
        ) : (
          <ReadOnlyNote text="Waiting for the requester to upload receipts." />
        )
      ) : r.status === "receipts-submitted" ? (
        finance && user?.role !== "auditor" ? (
          <ReconcileWork d={d} />
        ) : (
          <ReconcileReadOnly d={d} />
        )
      ) : r.status === "reconciled" ? (
        <ReconcileReadOnly d={d} />
      ) : (
        <EmptyState
          title="Nothing to reconcile yet"
          description="Receipts are checked after the request is paid."
          action={
            <Button asChild variant="outline">
              <Link href={`/requisitions/${r.ref}`}>Open {r.ref}</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}

function ReadOnlyNote({ text }: { text: string }) {
  return <Callout tone="info">{text}</Callout>;
}

/** Lines ⇄ receipts table. Click R1 to show that receipt; selecting a receipt highlights its line. */
function LinesTable({
  d,
  selected,
  onSelect,
  editable,
}: {
  d: RequisitionDetail;
  selected?: string;
  onSelect: (receiptId: string) => void;
  editable: boolean;
}) {
  const v = d.reconcile;
  const setActual = useMutation(operationsApi.setReconcileActual);
  const accept = useMutation(operationsApi.acceptReceipt);
  const [reason, setReason] = useState("");
  const [reasonTouched, setReasonTouched] = useState(false);
  const db = useOpsDb("requisition", d.requisition.id);
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full sm:min-w-[34rem] text-sm">
        <caption className="sr-only">Paid lines against receipts</caption>
        <thead className="bg-subtle text-xs text-ink-4">
          {/* Phone: each row becomes a small grid (line / actual + receipt / check), so no sideways scroll. */}
          <tr className="max-sm:hidden">
            <th className="px-3 py-2 text-left font-medium">Line</th>
            <th className="px-3 py-2 text-right font-medium max-sm:hidden">
              Paid
            </th>
            <th className="px-3 py-2 text-right font-medium">Actual</th>
            <th className="px-3 py-2 text-center font-medium">Receipt</th>
            <th className="px-3 py-2 text-left font-medium max-sm:hidden">
              Check
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider">
          {v.lines.map((l) => {
            const on = !!l.receipt && l.receipt.id === selected;
            return (
              <tr
                key={l.index}
                className={cn(
                  "max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto]",
                  on && "bg-brand-tint/60",
                )}
              >
                <td className="px-3 py-2.5 font-medium max-sm:col-span-2 max-sm:pb-1">
                  {l.description}
                  <span className="block text-xs font-normal text-ink-4 sm:hidden">
                    Paid {formatRWF(l.paid)}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums max-sm:hidden">
                  {formatRWF(l.paid)}
                </td>
                <td className="px-3 py-2.5 text-right max-sm:py-1 max-sm:text-left">
                  {editable ? (
                    <div className="w-32 sm:ml-auto">
                      <MoneyField
                        aria-label={`Actual for ${l.description}`}
                        value={l.actual}
                        onChange={(n) => {
                          setActual
                            .run(d.requisition.ref, l.index, n)
                            .catch((e: unknown) =>
                              notify.error("Couldn't save the amount.", {
                                description: errorText(e),
                              }),
                            );
                        }}
                      />
                    </div>
                  ) : (
                    <span className="tabular-nums">{formatRWF(l.actual)}</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-center max-sm:self-center max-sm:py-1">
                  {l.receipt ? (
                    <button
                      type="button"
                      onClick={() => onSelect(l.receipt!.id)}
                      aria-pressed={on}
                      aria-label={`Show receipt ${l.tag} for ${l.description}`}
                      className={cn(
                        "rounded-[8px] border px-2 py-0.5 text-xs font-semibold",
                        on
                          ? "border-brand bg-brand text-white"
                          : "border-line bg-surface text-brand-ink hover:bg-brand-tint",
                      )}
                    >
                      {l.tag}
                    </button>
                  ) : (
                    <span className="text-ink-5">–</span>
                  )}
                </td>
                <td className="px-3 py-2.5 max-sm:col-span-2 max-sm:pt-1 [&>*]:flex [&>*]:w-fit">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 text-[13px]",
                      l.check.state === "ok"
                        ? "text-success"
                        : l.check.state === "warn"
                          ? "text-warning"
                          : "text-danger",
                    )}
                  >
                    {l.check.state === "ok" ? (
                      <CheckCircle2Icon className="size-4" aria-hidden />
                    ) : l.check.state === "warn" ? (
                      <AlertTriangleIcon className="size-4" aria-hidden />
                    ) : (
                      <XCircleIcon className="size-4" aria-hidden />
                    )}
                    {l.check.text}
                  </span>
                  {l.accepted ? (
                    <span className="block text-xs text-ink-4">
                      Accepted by{" "}
                      {
                        db.users
                          .find((u) => u.id === l.accepted!.byId)
                          ?.name.split(" ")[0]
                      }
                      : “{l.accepted.reason}”
                    </span>
                  ) : null}
                  {editable &&
                  l.receipt &&
                  !l.receipt.ebmNumber &&
                  !l.accepted ? (
                    <Popover
                      onOpenChange={(o) =>
                        !o && (setReason(""), setReasonTouched(false))
                      }
                    >
                      <PopoverTrigger asChild>
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-xs"
                        >
                          Accept anyway
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-72">
                        <FormField
                          label="Why accept without EBM?"
                          htmlFor={`acc-${l.index}`}
                          required
                          error={
                            reasonTouched && reason.trim().length < 3
                              ? "Reason is required to accept without EBM."
                              : undefined
                          }
                        >
                          <Input
                            id={`acc-${l.index}`}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g. Rural supplier, no EBM"
                          />
                        </FormField>
                        <Button
                          size="sm"
                          className="mt-3 w-full"
                          loading={accept.pending}
                          onClick={async () => {
                            setReasonTouched(true);
                            if (reason.trim().length < 3) return;
                            try {
                              await accept.run(
                                d.requisition.ref,
                                l.receipt!.id,
                                reason,
                              );
                              notify.success(`${l.tag} accepted without EBM`);
                            } catch (e) {
                              notify.error("Couldn't accept the receipt.", {
                                description: errorText(e),
                              });
                            }
                          }}
                        >
                          Accept {l.tag}
                        </Button>
                      </PopoverContent>
                    </Popover>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-line font-semibold max-sm:flex max-sm:flex-wrap max-sm:items-center">
            <td className="px-3 py-2.5 max-sm:flex-1">Totals</td>
            <td className="px-3 py-2.5 text-right tabular-nums max-sm:hidden">
              {formatRWF(v.paid)}
            </td>
            <td className="px-3 py-2.5 text-right tabular-nums">
              {formatRWF(v.actual)}
            </td>
            <td colSpan={2} className="px-3 py-2.5">
              {v.unspent > 0 ? (
                <Chip tone="success">{formatRWF(v.unspent)} unspent</Chip>
              ) : v.unspent < 0 ? (
                <Chip tone="danger">{formatRWF(-v.unspent)} overspent</Chip>
              ) : (
                <Chip tone="neutral">Fully spent</Chip>
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ChecksList({ d }: { d: RequisitionDetail }) {
  const v = d.reconcile;
  return (
    <div>
      <div className="mb-1 text-sm font-semibold">
        {v.passed} of {v.checks.length} checks passed
      </div>
      <ul aria-live="polite">
        {[
          ...v.checks.filter((c) => c.state !== "ok"),
          ...v.checks.filter((c) => c.state === "ok"),
        ].map((c) => (
          <CheckItem key={c.text} state={checkState(c.state)}>
            {c.text}
          </CheckItem>
        ))}
      </ul>
    </div>
  );
}

/** Returned cash: shows the deposit once recorded, or the unspent amount with "Record returned cash". */
function CashReturnCard({
  d,
  editable,
}: {
  d: RequisitionDetail;
  editable: boolean;
}) {
  const db = useOpsDb("requisition", d.requisition.id);
  const v = d.reconcile;
  const [open, setOpen] = useState(false);
  const requester = d.row.requester?.name.split(" ")[0] ?? "the requester";
  if (v.unspent <= 0 && !v.returned) return null;
  const acc = v.returned
    ? db.accounts.find((a) => a.id === v.returned!.accountId)
    : undefined;
  return (
    <Panel>
      {v.returned ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2Icon className="size-5 text-success" aria-hidden />{" "}
            Returned by {requester}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              <Money
                amount={v.returned.amount}
                unit
                className="font-semibold"
              />{" "}
              · {formatDate(v.returned.date, "short")} · ref{" "}
              <MonoRef value={v.returned.reference} />
            </span>
            <Chip tone="success">
              <CheckIcon className="size-3" aria-hidden /> Received in{" "}
              {acc?.name}
            </Chip>
          </div>
          <div className="flex gap-3">
            {acc ? (
              <Link
                href={`/finance/accounts?account=${acc.slug}`}
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
              >
                View in account{" "}
                <ArrowRightIcon className="size-4" aria-hidden />
              </Link>
            ) : null}
            {editable && v.returned.amount !== v.unspent ? (
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => setOpen(true)}
              >
                Update ({formatRWF(v.unspent, true)} unspent now)
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold">
              {formatRWF(v.unspent, true)} unspent
            </div>
            <p className="text-sm text-ink-4">
              {requester} must hand it back before this can close.
            </p>
          </div>
          {editable ? (
            <Button variant="outline" onClick={() => setOpen(true)}>
              <PlusIcon /> Record returned cash
            </Button>
          ) : null}
        </div>
      )}
      {open ? <CashReturnModal d={d} onClose={() => setOpen(false)} /> : null}
    </Panel>
  );
}

function CashReturnModal({
  d,
  onClose,
}: {
  d: RequisitionDetail;
  onClose: () => void;
}) {
  const db = useOpsDb("requisition", d.requisition.id);
  const v = d.reconcile;
  const [accountId, setAccountId] = useState(
    db.accounts.find((a) => a.kind === "momo")?.id ?? "",
  );
  const [amount, setAmount] = useState<number | null>(v.unspent);
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(today());
  const [touched, setTouched] = useState(false);
  const rec = useMutation(operationsApi.recordCashReturn);
  const errors = {
    accountId: accountId
      ? undefined
      : "Choose the account the money went into.",
    amount:
      amount === v.unspent
        ? undefined
        : `The unspent amount is ${formatRWF(v.unspent, true)}.`,
    reference:
      reference.trim().length >= 4
        ? undefined
        : "Enter the MoMo or deposit reference.",
    date:
      date && date <= today() ? undefined : "The date can't be in the future.",
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Record returned cash"
      description={`${formatRWF(v.unspent, true)} unspent on ${d.requisition.ref}.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={rec.pending}
            onClick={async () => {
              setTouched(true);
              if (Object.values(errors).some(Boolean)) return;
              try {
                const x = await rec.run(d.requisition.ref, {
                  accountId,
                  amount: amount!,
                  reference,
                  date,
                });
                notify.success(
                  `${formatRWF(amount!, true)} recorded in ${x.account}`,
                );
                onClose();
              } catch (e) {
                notify.error("Couldn't record the return.", {
                  description: errorText(e),
                });
              }
            }}
          >
            Record return
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Received in"
          htmlFor="cr-acc"
          required
          error={touched ? errors.accountId : undefined}
        >
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger id="cr-acc" className="w-full">
              <SelectValue placeholder="Choose an account" />
            </SelectTrigger>
            <SelectContent>
              {db.accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name} {a.numberMasked}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="Amount"
          htmlFor="cr-amt"
          required
          error={touched ? errors.amount : undefined}
        >
          <MoneyField id="cr-amt" value={amount} onChange={setAmount} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Reference"
            htmlFor="cr-ref"
            required
            error={touched ? errors.reference : undefined}
          >
            <Input
              id="cr-ref"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="MP261221.0912.R33"
            />
          </FormField>
          <FormField
            label="Date"
            htmlFor="cr-date"
            required
            error={touched ? errors.date : undefined}
          >
            <IsoDatePicker id="cr-date" value={date} onChange={setDate} />
          </FormField>
        </div>
      </div>
    </Modal>
  );
}

function ExpenseCard({ d }: { d: RequisitionDetail }) {
  const db = useOpsDb("requisition", d.requisition.id);
  const r = d.requisition;
  const v = d.reconcile;
  const link =
    r.link?.type === "event"
      ? db.events.find((e) => e.id === r.link!.id)?.name
      : r.link?.type === "property"
        ? db.properties.find((p) => p.id === r.link!.id)?.name
        : undefined;
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <ScaleIcon className="mt-0.5 size-5 text-ink-4" aria-hidden />
          <div>
            <div className="font-semibold">Expense to book</div>
            <div className="text-xs text-ink-4">
              {categoryLabel(r.category)}
            </div>
          </div>
        </div>
        <Money amount={v.actual} unit className="text-xl font-semibold" />
      </div>
      {link ? (
        <p className="mt-2 text-sm text-ink-3">Linked to {link}</p>
      ) : null}
      {d.budget ? (
        <BudgetImpactBar
          className="mt-3"
          label={`Budget ${d.budget.label}`}
          budget={d.budget.budget}
          spent={Math.max(
            0,
            d.budget.spent - (v.paid - (v.returned?.amount ?? 0)),
          )}
          committed={d.budget.committed}
          request={v.actual}
        />
      ) : (
        <p className="mt-2 text-xs text-ink-4">
          No budget line for this category.
        </p>
      )}
    </Panel>
  );
}

/** Finance's working view: lines, receipts, cash return, checks and the three decisions. */
function ReconcileWork({ d }: { d: RequisitionDetail }) {
  const r = d.requisition;
  const v = d.reconcile;
  const [idx, setIdx] = useState(0);
  const [tab, setTab] = useState<"lines" | "receipts">("lines");
  const [askNew, setAskNew] = useState(false);
  const [reject, setReject] = useState(false);
  const [complete, setComplete] = useState(false);
  const [rejectWhy, setRejectWhy] = useState("");
  const [rejectTouched, setRejectTouched] = useState(false);
  const done = useMutation(operationsApi.completeReconciliation);
  const rej = useMutation(operationsApi.rejectReceipts);
  const selected = v.receipts[idx]?.id;
  const onSelect = (id: string) => {
    setIdx(
      Math.max(
        0,
        v.receipts.findIndex((x) => x.id === id),
      ),
    );
    setTab("receipts");
  };
  const requester = d.row.requester?.name.split(" ")[0] ?? "the requester";
  const early = v.receipts.find(
    (x) => r.payment && x.date < r.payment.paidAt.slice(0, 10),
  );
  return (
    <>
      {early ? (
        <Banner tone="warning">
          Receipt {v.tagOf(early)} is dated before the payment (
          {formatDate(r.payment!.paidAt, "short")}).
        </Banner>
      ) : null}
      <SegmentedControl
        aria-label="Show"
        className="self-start md:hidden"
        value={tab}
        onChange={setTab}
        segments={[
          { value: "lines", label: "Lines" },
          { value: "receipts", label: `Receipts (${v.receipts.length})` },
        ]}
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] xl:items-start">
        <div
          className={cn(
            "flex min-w-0 flex-col gap-4",
            tab !== "lines" && "max-md:hidden",
          )}
        >
          <LinesTable d={d} selected={selected} onSelect={onSelect} editable />
          <CashReturnCard d={d} editable />
          <ExpenseCard d={d} />
          <Callout tone="info">
            The paid amount stays as an advance until you complete this.
          </Callout>
        </div>
        <Panel
          title="Receipt view"
          className={cn(
            "xl:sticky xl:top-24",
            tab !== "receipts" && "max-md:hidden",
          )}
        >
          <ReceiptViewer
            receipts={v.receipts.map((x) => ({
              id: x.id,
              vendor: x.vendor,
              amount: x.amount,
              date: x.date,
              status: x.status,
              label: v.tagOf(x),
              text: x.text,
            }))}
            index={idx}
            onIndexChange={setIdx}
          />
          <div className="mt-4 border-t border-line pt-3">
            <ChecksList d={d} />
          </div>
        </Panel>
      </div>
      {v.blockers.length ? (
        <ul
          className="flex flex-col gap-1 text-sm text-ink-3"
          aria-live="polite"
        >
          {v.blockers.map((b) => (
            <li key={b} className="flex items-center gap-2">
              <AlertTriangleIcon className="size-4 text-warning" aria-hidden />{" "}
              {b}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="sticky bottom-(--bottom-nav) z-10 -mx-4 flex flex-wrap items-center gap-2 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:-mx-8 md:px-8 max-md:fixed max-md:inset-x-0 max-md:mx-0">
        <Button
          variant="outline"
          onClick={() => setAskNew(true)}
          className="max-sm:flex-1"
        >
          Request new receipt
        </Button>
        <Button
          variant="outline"
          className="border-danger/40 text-danger hover:bg-danger-tint max-sm:flex-1"
          onClick={() => setReject(true)}
        >
          <Trash2Icon /> Reject receipts
        </Button>
        <Button
          className="ml-auto max-sm:w-full"
          onClick={() =>
            v.blockers.length ? notify.error(v.blockers[0]!) : setComplete(true)
          }
          aria-describedby={v.blockers.length ? "rc-block" : undefined}
        >
          <CheckIcon /> Mark complete · book {formatRWF(v.actual, true)}
        </Button>
        {v.blockers.length ? (
          <span id="rc-block" className="sr-only">
            {v.blockers.join(" ")}
          </span>
        ) : null}
      </div>
      {askNew ? (
        <RequestReceiptModal d={d} onClose={() => setAskNew(false)} />
      ) : null}
      <ConfirmDialog
        open={reject}
        onOpenChange={setReject}
        title={`Reject the receipts for ${r.ref}?`}
        description={`${requester} must resubmit receipts or repay the advance. The request goes back to “receipts due”.`}
        confirmLabel="Reject receipts"
        danger
        loading={rej.pending}
        onConfirm={async () => {
          setRejectTouched(true);
          if (rejectWhy.trim().length < 5) return;
          try {
            await rej.run(r.ref, rejectWhy);
            setReject(false);
            notify.info(`Receipts rejected · ${requester} notified`);
          } catch (e) {
            notify.error("Couldn't reject the receipts.", {
              description: errorText(e),
            });
          }
        }}
      >
        <FormField
          label="Reason"
          htmlFor="rj-why"
          required
          error={
            rejectTouched && rejectWhy.trim().length < 5
              ? "Say why the receipts are rejected."
              : undefined
          }
        >
          <Textarea
            id="rj-why"
            value={rejectWhy}
            onChange={(e) => setRejectWhy(e.target.value)}
          />
        </FormField>
      </ConfirmDialog>
      <ConfirmDialog
        open={complete}
        onOpenChange={setComplete}
        title={`Book ${formatRWF(v.actual, true)}?`}
        description={`Book ${formatRWF(v.actual, true)} to ${categoryLabel(r.category)}${d.budget ? ` (${d.budget.label})` : ""} and close the advance?`}
        confirmLabel="Mark complete"
        loading={done.pending}
        onConfirm={async () => {
          try {
            const x = await done.run(r.ref);
            setComplete(false);
            notify.success(
              `${r.ref} complete · ${formatRWF(x.actual, true)} booked${x.budget ? ` to ${x.budget}` : ""}`,
            );
          } catch (e) {
            setComplete(false);
            notify.error("Couldn't book the expense. Nothing was posted.", {
              description: errorText(e),
            });
          }
        }}
      />
    </>
  );
}

function RequestReceiptModal({
  d,
  onClose,
}: {
  d: RequisitionDetail;
  onClose: () => void;
}) {
  const v = d.reconcile;
  const flagged = v.lines
    .filter((l) => l.receipt && l.check.state !== "ok")
    .map((l) => l.receipt!.id);
  const [ids, setIds] = useState<string[]>(
    flagged.length ? flagged : v.receipts.slice(0, 1).map((x) => x.id),
  );
  const [msg, setMsg] = useState(
    flagged.length
      ? `Please send a clearer receipt with an EBM number for ${flagged.map((id) => v.tagOf(v.receipts.find((x) => x.id === id)!)).join(", ")}.`
      : "",
  );
  const [touched, setTouched] = useState(false);
  const ask = useMutation(operationsApi.requestNewReceipt);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Request a new receipt"
      description="The chosen receipts are set aside and the requester is asked to upload new ones."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={ask.pending}
            onClick={async () => {
              setTouched(true);
              if (!ids.length || msg.trim().length < 5) return;
              try {
                const x = await ask.run(d.requisition.ref, ids, msg);
                notify.info(
                  `Asked ${x.requester.split(" ")[0]} for a better receipt (${ids.map((id) => v.tagOf(v.receipts.find((r) => r.id === id)!)).join(", ")})`,
                );
                onClose();
              } catch (e) {
                notify.error("Couldn't send the request.", {
                  description: errorText(e),
                });
              }
            }}
          >
            Send request
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">
          Receipts to replace
        </legend>
        {v.receipts.map((x) => (
          <label key={x.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={ids.includes(x.id)}
              onCheckedChange={(c) =>
                setIds(c ? [...ids, x.id] : ids.filter((i) => i !== x.id))
              }
            />
            {v.tagOf(x)} · {x.vendor} · {formatRWF(x.amount, true)}
          </label>
        ))}
        {touched && !ids.length ? (
          <p className="text-xs text-danger">Pick the receipt to replace.</p>
        ) : null}
      </fieldset>
      <FormField
        label="Message"
        htmlFor="nr-msg"
        required
        error={
          touched && msg.trim().length < 5
            ? "Say what's wrong with the receipt."
            : undefined
        }
        className="mt-3"
      >
        <Textarea
          id="nr-msg"
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
        />
      </FormField>
    </Modal>
  );
}

/** Read-only view (requester, auditor, or after completion). */
function ReconcileReadOnly({ d }: { d: RequisitionDetail }) {
  const v = d.reconcile;
  const [idx, setIdx] = useState(0);
  const db = useOpsDb("requisition", d.requisition.id);
  const r = d.requisition;
  return (
    <>
      {r.status === "reconciled" ? (
        <Banner tone="success">
          Complete · {formatRWF(v.actual, true)} booked{" "}
          {r.reconcile?.completedAt
            ? `on ${formatDate(r.reconcile.completedAt, "medium")}`
            : ""}
          {r.reconcile?.completedBy
            ? ` by ${db.users.find((u) => u.id === r.reconcile!.completedBy)?.name}`
            : ""}
          .
        </Banner>
      ) : (
        <Callout tone="info">
          Finance is checking these receipts. You&apos;ll be notified if
          anything is missing.
        </Callout>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <LinesTable
            d={d}
            selected={v.receipts[idx]?.id}
            onSelect={(id) =>
              setIdx(
                Math.max(
                  0,
                  v.receipts.findIndex((x) => x.id === id),
                ),
              )
            }
            editable={false}
          />
          <CashReturnCard d={d} editable={false} />
        </div>
        <Panel title="Receipt view">
          <ReceiptViewer
            receipts={v.receipts.map((x) => ({
              id: x.id,
              vendor: x.vendor,
              amount: x.amount,
              date: x.date,
              status: x.status,
              label: v.tagOf(x),
              text: x.text,
            }))}
            index={idx}
            onIndexChange={setIdx}
          />
          <div className="mt-4 border-t border-line pt-3">
            <ChecksList d={d} />
          </div>
        </Panel>
      </div>
    </>
  );
}

/** While the request is with the requester: the S64 receipts flow (requester) or a reminder (Finance). */
function UploadReceipts({ d }: { d: RequisitionDetail }) {
  const r = d.requisition;
  const { user } = useSession();
  const due = receiptsDueOn(r);
  if (user?.id === r.requesterId) return <ReceiptsWork reqRef={r.ref} />;
  return (
    <EmptyState
      title={`${d.row.requester?.name.split(" ")[0] ?? "The requester"} hasn't sent receipts yet.`}
      description={due ? `Due ${formatDate(due, "medium")}.` : undefined}
      action={<ReceiptReminderButton r={r} />}
    />
  );
}
