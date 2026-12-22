"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CopyIcon,
  MailIcon,
  SendIcon,
  UploadIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/auth/session";
import { SummaryStrip } from "@/components/blocks/cards";
import { BulkActionBar } from "@/components/blocks/bars";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { PaperDocument } from "@/components/blocks/documents";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { UploadModal } from "@/components/sections/shared/files";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { InitialsSquare } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { LinkTabs } from "@/components/ui/link-tabs";
import { MoneyField } from "@/components/ui/money-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { financeApi, useDb, useQuery } from "@/data/api";
import type { BillPatch } from "@/data/api/finance";
import { addDays, today } from "@/data/clock";
import { accountBalance, billTotal } from "@/data/selectors/finance";
import {
  billsOwed,
  EBM_PATTERN,
  type BillView,
} from "@/data/selectors/finance-views";
import { check } from "@/domain/permissions";
import type { Bill } from "@/domain/finance";
import { vatOnNet, withinLimit } from "@/domain/rules";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { guardPanel } from "@/lib/panel-guard";
import { cn } from "@/lib/utils";
import { MONEY_TABS } from "./invoices";
import {
  BillStatusChip,
  billStatusLabel,
  categoryOptions,
  DEPT_OPTIONS,
  SimpleSelect,
} from "./parts";

const VIEWS = [
  "to-review",
  "awaiting",
  "approved",
  "scheduled",
  "paid",
  "all",
] as const;
const VIEW_LABEL: Record<BillView, string> = {
  "to-review": "To review",
  awaiting: "Waiting approval",
  approved: "Approved",
  scheduled: "Scheduled",
  paid: "Paid",
  all: "All",
};
const SPEC = {
  status: { ...parseAsEnum(VIEWS), default: "to-review" as BillView },
  q: { ...parseAsString, default: "" },
  bill: { ...parseAsString, default: "", history: "push" as const },
};
const col = createColumnHelper<typeof dataTableFeatures, Bill>();

/** S41 supplier bills: review captured bills, approve within limit, schedule or pay (?bill= opens the review panel). */
export function BillsList() {
  const db = useDb();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => financeApi.getBills(q.status), [q.status]);
  const [sel, setSel] = useState<Record<string, true>>({});
  const [upload, setUpload] = useState(false);
  const d = data.data;
  const needle = q.q.trim().toLowerCase();
  const rows = (d?.rows ?? []).filter(
    (b) =>
      !needle ||
      `${b.supplierName} ${b.supplierRef ?? ""} ${b.ref} ${b.description}`
        .toLowerCase()
        .includes(needle),
  );
  const owed = billsOwed(db);
  // Desktop opens the first bill waiting for review (S41 design), once per visit so closing sticks.
  const firstReview = q.status === "to-review" && !q.bill ? rows[0]?.ref : undefined;
  const [billDirty, setBillDirty] = useState(false);
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !d) return;
    autoOpened.current = true;
    if (firstReview && window.matchMedia("(min-width: 1280px)").matches)
      setQ({ bill: firstReview }, "replace");
  }, [d, firstReview, setQ]);
  const selected = rows.filter((b) => sel[b.id]);
  const columns = col.columns([
        col.accessor("supplierName", {
          header: "Supplier",
          cell: (c) => (
            <span className="flex min-w-44 items-center gap-2.5">
              <InitialsSquare name={c.getValue()} />
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {c.getValue()}
                </span>
                <span className="block truncate text-xs text-ink-4">
                  {c.row.original.description}
                </span>
              </span>
            </span>
          ),
        }),
        col.accessor((b) => b.supplierRef ?? b.ref, {
          id: "no",
          header: "Bill no.",
          cell: (c) => (
            <span className="font-mono text-[13px]">{c.getValue()}</span>
          ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor("dueDate", {
          header: "Due",
          cell: (c) => (
            <span
              className={cn(
                "whitespace-nowrap",
                c.getValue() < today() &&
                  c.row.original.status !== "paid" &&
                  "font-medium text-danger",
              )}
            >
              {formatDate(c.getValue(), "short")}
            </span>
          ),
        }),
        col.accessor((b) => billTotal(b), {
          id: "amount",
          header: "Amount",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: {
            numeric: true,
            footer: (
              <span className="tabular-nums">
                {formatRWF(rows.reduce((s, b) => s + billTotal(b), 0))}
              </span>
            ),
          },
        }),
        col.display({
          id: "status",
          header: "Status",
          cell: (c) => <BillStatusChip bill={c.row.original} />,
        }),
      ]);
  const bulkApprove = async () => {
    try {
      const r = await financeApi.approveBills(
        selected.filter((b) => b.status === "draft").map((b) => b.id),
      );
      setSel({});
      notify.success(
        `${r.approved} bill${r.approved === 1 ? "" : "s"} approved${r.routed ? `, ${r.routed} sent for approval` : ""}.`,
      );
    } catch (e) {
      notify.error("Couldn't approve every bill.", {
        description: errorText(e),
      });
    }
  };
  return (
    <ListPage
      title="Invoices & bills"
      tabs={<LinkTabs tabs={MONEY_TABS} label="Invoices and bills" />}
      error={data.error && !d ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <ExportMenu
            title="Bills"
            module="invoices"
            noun="bills"
            rows={rows}
            columns={[
              { header: "Ref", value: (b) => b.ref },
              { header: "Supplier", value: (b) => b.supplierName },
              { header: "Bill no.", value: (b) => b.supplierRef ?? "" },
              { header: "Due", value: (b) => b.dueDate },
              { header: "Total", value: (b) => billTotal(b) },
              { header: "Status", value: (b) => billStatusLabel(b) },
            ]}
          />
          <Button onClick={() => setUpload(true)}>
            <UploadIcon /> Upload bill
          </Button>
        </>
      }
      kpis={
        <SummaryStrip className="max-md:flex-row [&>div]:max-md:px-3">
          <div>
            <p className="text-sm text-ink-3">We owe</p>
            <p className="text-lg font-semibold tabular-nums md:text-2xl">
              {formatRWF(owed.total)}
            </p>
          </div>
          <div className="bg-warning-soft/60 -my-4 py-4 max-md:-mx-3 max-md:px-3 md:-mx-5 md:px-5">
            <p className="text-sm text-ink-3">Due this week</p>
            <p className="text-lg font-semibold text-warning tabular-nums md:text-2xl">
              {formatRWF(owed.thisWeek)}
            </p>
          </div>
          <div>
            <p className="text-sm text-ink-3">Later</p>
            <p className="text-lg font-semibold tabular-nums md:text-2xl">
              {formatRWF(owed.later)}
            </p>
          </div>
        </SummaryStrip>
      }
      banner={
        <Banner
          tone="info"
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                navigator.clipboard
                  ?.writeText("bills@pec.rw")
                  .then(() => notify.info("Address copied."))
              }
            >
              <CopyIcon /> Copy
            </Button>
          }
        >
          Forward supplier bills to{" "}
          <strong className="font-mono">bills@pec.rw</strong> — they are read
          and land in “To review”.
        </Banner>
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Supplier, bill no. or ref",
          }}
          chips={{
            options: VIEWS.map((v) => ({
              value: v,
              label: VIEW_LABEL[v],
              count: d?.counts[v],
              tone: v === "to-review" ? ("warning" as const) : undefined,
            })),
            value: q.status,
            onChange: (v) => (setSel({}), setQ({ status: v })),
            label: "Status",
          }}
          resultCount={d ? rows.length : undefined}
          noun="bills"
        />
      }
      bulkBar={
        <BulkActionBar count={selected.length} onClear={() => setSel({})}>
          <Button
            size="sm"
            onClick={bulkApprove}
            disabled={!selected.some((b) => b.status === "draft")}
          >
            Approve {selected.filter((b) => b.status === "draft").length}
          </Button>
        </BulkActionBar>
      }
      panel={
        <>
          {q.bill ? (
            <SidePanel
              open
              size="lg"
              fullPageOnMobile
              dirty={billDirty}
              onOpenChange={(o) => !o && setQ({ bill: "" })}
              title={<span className="sr-only">Bill {q.bill}</span>}
            >
              <BillPanel
                key={q.bill}
                billRef={q.bill}
                onDirty={setBillDirty}
                onDone={() => setQ({ bill: "" })}
              />
            </SidePanel>
          ) : null}
          <UploadModal
            open={upload}
            onOpenChange={setUpload}
            accept="application/pdf,image/*"
            maxSize={10_000_000}
            onUpload={async () => {
              notify.info(
                "Reading the bill… usually under 30 seconds.",
                "It appears in To review when it's ready.",
              );
            }}
          />
        </>
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(b) => b.id}
        loading={data.loading && !d}
        selection={sel}
        onSelectionChange={setSel}
        onRowClick={(b) => guardPanel(() => setQ({ bill: b.ref }))}
        activeRowId={rows.find((b) => b.ref === q.bill)?.id}
        rowTone={(b) =>
          b.status !== "paid" && b.dueDate < today()
            ? "danger"
            : b.status !== "paid" && b.dueDate <= addDays(today(), 7)
              ? "warning"
              : undefined
        }
        showFooter
        pageSize={20}
        caption="Bills"
        mobileCard={(b) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{b.supplierName}</span>
              <span className="font-semibold tabular-nums">
                {formatRWF(billTotal(b))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-ink-4">
              <span>
                <span className="font-mono">{b.supplierRef ?? b.ref}</span> ·
                due {formatDate(b.dueDate, "short")}
              </span>
              <BillStatusChip bill={b} />
            </div>
          </div>
        )}
        empty={
          q.status === "to-review" ? (
            <EmptyState
              icon={<CheckCircle2Icon />}
              title="No bills to review."
              description="Forward supplier bills to bills@pec.rw or upload one."
              action={
                <Button onClick={() => setUpload(true)}>Upload bill</Button>
              }
            />
          ) : (
            <EmptyState
              title={`No ${VIEW_LABEL[q.status].toLowerCase()} bills.`}
            />
          )
        }
      />
      {d && rows.length ? (
        <p className="text-right text-sm text-ink-3">
          Total shown:{" "}
          {formatRWF(
            rows.reduce((s, b) => s + billTotal(b), 0),
            true,
          )}
        </p>
      ) : null}
    </ListPage>
  );
}

/** S41 capture review: form on the left, the original on the right (tabs below lg). */
export function BillPanel({
  billRef,
  onDone,
  onDirty,
}: {
  billRef: string;
  onDone: () => void;
  /** Unsaved edits, for the panel's "Discard changes?" guard. */
  onDirty?: (dirty: boolean) => void;
}) {
  const db = useDb();
  const { user } = useSession();
  const res = useQuery(() => financeApi.getBill(billRef), [billRef]);
  const [form, setForm] = useState<BillPatch>({});
  const formDirty = Object.keys(form).length > 0;
  useEffect(() => onDirty?.(formDirty), [formDirty, onDirty]);
  const [dueOk, setDueOk] = useState(false);
  const [tab, setTab] = useState<"details" | "original">("details");
  const [modal, setModal] = useState<"reject" | "schedule" | "pay">();
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [notifySupplier, setNotifySupplier] = useState(true);
  const [when, setWhen] = useState("");
  const d = res.data;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the edit buffer when another bill opens
    setForm({});
    setDueOk(false);
  }, [billRef]);
  if (res.error && !d)
    return (
      <ErrorState
        title="Couldn't load this bill."
        description={errorText(res.error)}
        onRetry={res.retry}
      />
    );
  if (!d || !user) return <LinesSkeleton rows={8} />;
  const b: Bill = { ...d.bill, ...form };
  const total = billTotal(b);
  const editable =
    b.status === "draft" ||
    b.status === "approved" ||
    b.status === "pending-approval";
  const canEdit = check(user, "invoices", "edit").ok && editable;
  const direct =
    check(user, "invoices", "approve", { amount: total }).ok &&
    withinLimit(user.role, total, user.approvalLimit);
  const canPay = check(user, "transactions", "create").ok;
  const errs = financeApi.billErrors(b);
  const vatExpected = vatOnNet(b.net);
  const ebmOk = !b.ebmNumber || EBM_PATTERN.test(b.ebmNumber);
  const payFrom = b.payFromAccountId ?? "acc-bk-main";
  const fromAcc = db.accounts.find((a) => a.id === payFrom);
  const supplier = db.suppliers.find((s) => s.name === b.supplierName);
  const lowDue = b.capturedFrom === "email" && b.status === "draft" && !dueOk;
  const set = (p: BillPatch) => setForm((f) => ({ ...f, ...p }));

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      if (Object.keys(form).length && editable)
        await financeApi.saveBill(b.id, form);
      const r = await fn();
      if (ok) notify.success(ok);
      setModal(undefined);
      return r;
    } catch (e) {
      notify.error("Couldn't save the bill.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const approvePay = async () => {
    const r = (await act(() =>
      financeApi.approveBill(b.id, canPay && direct ? payFrom : undefined),
    )) as Awaited<ReturnType<typeof financeApi.approveBill>> | undefined;
    if (!r) return;
    if (r.status === "paid")
      notify.success(
        `Paid ${formatRWF(total, true)} to ${b.supplierName} — reference ${"reference" in r ? r.reference : ""}.`,
      );
    else if (r.status === "pending-approval")
      notify.info(
        `Sent for approval — ${"approver" in r ? r.approver : "Finance"} will review.`,
      );
    else notify.success(`${b.supplierRef ?? b.ref} approved.`);
    onDone();
  };
  const primary =
    b.status === "draft"
      ? direct
        ? canPay
          ? `Approve & pay ${formatRWF(total, true)}`
          : "Approve"
        : "Send for approval"
      : b.status === "approved" && canPay
        ? `Pay ${formatRWF(total, true)} now`
        : undefined;

  const details = (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="b1">
        <h3 id="b1" className="mb-3 text-sm font-semibold">
          1 · Supplier & details
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            label="Supplier"
            htmlFor="b-sup"
            className="sm:col-span-2"
            error={errs.supplierName}
            helper={
              supplier
                ? `Known supplier · TIN ${supplier.tin}`
                : "New supplier — check the TIN on the bill."
            }
          >
            <Input
              id="b-sup"
              value={b.supplierName}
              disabled={!canEdit}
              onChange={(e) => set({ supplierName: e.target.value })}
            />
          </FormField>
          <FormField
            label="Bill number"
            htmlFor="b-no"
            required
            error={errs.supplierRef}
          >
            <Input
              id="b-no"
              value={b.supplierRef ?? ""}
              disabled={!canEdit}
              onChange={(e) => set({ supplierRef: e.target.value })}
            />
          </FormField>
          <FormField label="Bill date" htmlFor="b-date">
            <Input
              id="b-date"
              type="date"
              value={b.billDate}
              disabled={!canEdit}
              onChange={(e) =>
                e.target.value && set({ billDate: e.target.value })
              }
            />
          </FormField>
          <FormField
            label="Due date"
            htmlFor="b-due"
            lowConfidence={lowDue}
            error={errs.dueDate}
            helper={
              lowDue
                ? `Read as ${formatDate(b.dueDate, "short")} — please confirm`
                : undefined
            }
            aside={
              lowDue && canEdit ? (
                <Button size="sm" variant="link" onClick={() => setDueOk(true)}>
                  Confirm
                </Button>
              ) : undefined
            }
          >
            <Input
              id="b-due"
              type="date"
              value={b.dueDate}
              disabled={!canEdit}
              onChange={(e) => (
                e.target.value && set({ dueDate: e.target.value }),
                setDueOk(true)
              )}
            />
          </FormField>
          <FormField
            label="EBM receipt no."
            htmlFor="b-ebm"
            error={
              ebmOk
                ? undefined
                : "EBM receipt number should look like 0219-2026-114380."
            }
            helper={b.ebmNumber && ebmOk ? "✓ Valid format" : undefined}
          >
            <Input
              id="b-ebm"
              value={b.ebmNumber ?? ""}
              disabled={!canEdit}
              onChange={(e) => set({ ebmNumber: e.target.value || undefined })}
            />
          </FormField>
          <FormField label="Amount before VAT" htmlFor="b-net" error={errs.net}>
            <MoneyField
              id="b-net"
              value={b.net}
              disabled={!canEdit}
              onChange={(v) => set({ net: v ?? 0 })}
            />
          </FormField>
          <FormField label="VAT 18%" htmlFor="b-vat" error={errs.vat}>
            <MoneyField
              id="b-vat"
              value={b.vat}
              disabled={!canEdit}
              onChange={(v) => set({ vat: v ?? 0 })}
            />
          </FormField>
          <FormField
            label="Withholding (15%)"
            htmlFor="b-wht"
            helper="Held back and paid to RRA when the supplier must be withheld."
          >
            <div className="flex items-center gap-2">
              <Switch
                id="b-wht"
                checked={b.withholding > 0}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  set({ withholding: v ? Math.round(b.net * 0.15) : 0 })
                }
              />
              <span className="text-sm tabular-nums">
                {formatRWF(b.withholding)}
              </span>
            </div>
          </FormField>
          <div className="flex flex-col justify-center rounded-lg bg-sunken px-4 py-3 sm:col-span-2">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">To pay</span>
              <span className="text-xl font-semibold tabular-nums">
                {formatRWF(total, true)}
              </span>
            </div>
            <p
              className={cn(
                "mt-1 flex items-center gap-1.5 text-sm",
                vatExpected === b.vat ? "text-success" : "text-warning",
              )}
            >
              {vatExpected === b.vat ? (
                <CheckCircle2Icon className="size-4" aria-hidden />
              ) : (
                <AlertTriangleIcon className="size-4" aria-hidden />
              )}
              {vatExpected === b.vat
                ? "Totals add up"
                : `VAT should be ${formatRWF(vatExpected)} (difference ${formatRWF(Math.abs(vatExpected - b.vat))} RWF)`}
            </p>
          </div>
        </div>
      </section>
      <section aria-labelledby="b2">
        <h3 id="b2" className="mb-3 text-sm font-semibold">
          2 · Department & links
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Department" htmlFor="b-dept">
            <SimpleSelect
              id="b-dept"
              value={b.departmentId}
              disabled={!canEdit}
              onChange={(v) => set({ departmentId: v })}
              options={DEPT_OPTIONS}
            />
          </FormField>
          <FormField label="Category" htmlFor="b-cat" error={errs.ledgerCode}>
            <SimpleSelect
              id="b-cat"
              value={b.ledgerCode}
              disabled={!canEdit}
              onChange={(v) => set({ ledgerCode: v })}
              options={categoryOptions(db, "expense")}
            />
          </FormField>
          {b.source ? (
            <p className="text-sm text-ink-3 sm:col-span-2">
              Linked to {b.source.type}{" "}
              <span className="font-mono">{b.source.id}</span>
            </p>
          ) : null}
        </div>
      </section>
      <section aria-labelledby="b3">
        <h3 id="b3" className="mb-3 text-sm font-semibold">
          3 · Payment details
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Pay from" htmlFor="b-from">
            <SimpleSelect
              id="b-from"
              value={payFrom}
              disabled={!canEdit}
              onChange={(v) => set({ payFromAccountId: v })}
              options={db.accounts.map((a) => ({
                value: a.id,
                label: `${a.name} · ${formatRWF(accountBalance(db, a.id))}`,
              }))}
            />
          </FormField>
          <FormField label="Pay to" htmlFor="b-to">
            <p id="b-to" className="flex h-9 items-center gap-1.5 text-sm">
              {b.supplierName}{" "}
              {supplier ? (
                <CheckCircle2Icon
                  className="size-4 text-success"
                  aria-label="Verified supplier"
                />
              ) : null}
            </p>
          </FormField>
        </div>
        {d.duplicate ? (
          <Callout tone="danger" className="mt-3">
            This looks like a duplicate of{" "}
            {d.duplicate.supplierRef ?? d.duplicate.ref} (
            {formatRWF(billTotal(d.duplicate))},{" "}
            {formatDate(d.duplicate.billDate, "short")}). Reject it unless you
            are sure.
          </Callout>
        ) : (
          <Callout tone="success" className="mt-3">
            Not a duplicate
            {d.last
              ? ` — last bill ${d.last.supplierRef ?? d.last.ref} ${d.last.status === "paid" ? `paid ${formatDate(d.last.paidAt ?? d.last.billDate, "short")}` : billStatusLabel(d.last).toLowerCase()} (${formatRWF(billTotal(d.last))})`
              : " — first bill from this supplier"}
            .
          </Callout>
        )}
        {b.status === "pending-approval" ? (
          <Callout tone="info" className="mt-3">
            Waiting for{" "}
            {d.approvals
              .find((a) => a.decision === "pending")
              ?.approverRole.replace("-", " ") ?? "approval"}
            . It can be paid once approved.
          </Callout>
        ) : null}
        {b.status === "void" && b.rejectReason ? (
          <Callout tone="warning" className="mt-3">
            Rejected: {b.rejectReason}
          </Callout>
        ) : null}
        {b.status === "approved" && !direct && !canPay ? (
          <p className="mt-3 text-sm text-ink-4">Approved. Finance pays it.</p>
        ) : null}
      </section>
    </div>
  );
  const original = (
    <PaperDocument className="aspect-auto p-5 text-[12px] md:p-6">
      <div className="flex items-center gap-3 border-b border-line pb-3">
        <InitialsSquare name={b.supplierName} size="lg" />
        <p className="font-semibold uppercase">{b.supplierName}</p>
      </div>
      <p className="mt-4 text-center font-serif text-lg font-semibold">
        INVOICE {b.supplierRef ?? b.ref}
      </p>
      <p className="text-center text-ink-3">{b.description}</p>
      <table className="mt-4 w-full tabular-nums">
        <tbody>
          <tr className="border-y border-line">
            <td className="p-1.5">{b.description.split(" – ")[0]}</td>
            <td className="p-1.5 text-right">{formatRWF(d.bill.net)}</td>
          </tr>
          <tr>
            <td className="p-1.5 text-right text-ink-3">VAT 18%</td>
            <td className="p-1.5 text-right">{formatRWF(d.bill.vat)}</td>
          </tr>
          <tr className="bg-sunken font-semibold">
            <td className="p-1.5 text-right">TOTAL</td>
            <td className="p-1.5 text-right">
              {formatRWF(d.bill.net + d.bill.vat)} RWF
            </td>
          </tr>
        </tbody>
      </table>
      <p
        className={cn(
          "mx-auto mt-4 w-fit rounded-lg px-3 py-1.5 font-semibold",
          lowDue ? "bg-warning-soft ring-2 ring-warning" : "bg-sunken",
        )}
      >
        Due: {d.bill.dueDate.split("-").reverse().join("/")}
      </p>
      {d.bill.ebmNumber ? (
        <p className="mt-4 text-ink-4">EBM {d.bill.ebmNumber}</p>
      ) : null}
    </PaperDocument>
  );

  return (
    <div className="flex min-h-full flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-4">Bill · {b.ref}</p>
          <h2 className="text-xl font-semibold">{b.supplierName}</h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <BillStatusChip bill={b} />
            {b.capturedFrom === "email" ? (
              <Chip tone="neutral">
                <MailIcon className="size-3" /> Captured from email ·{" "}
                {formatDate(b.createdAt, "datetime")}
              </Chip>
            ) : null}
            {b.scheduledFor ? (
              <Chip tone="brand">
                Scheduled {formatDate(b.scheduledFor, "short")}
              </Chip>
            ) : null}
          </div>
        </div>
        {canEdit ? (
          <ActionMenu
            items={[
              ...(b.status === "approved"
                ? [
                    {
                      label: b.scheduledFor
                        ? "Unschedule"
                        : "Schedule payment…",
                      onSelect: () =>
                        b.scheduledFor
                          ? act(
                              () => financeApi.unscheduleBill(b.id),
                              "Payment unscheduled.",
                            )
                          : (setWhen(b.dueDate < today() ? today() : b.dueDate),
                            setModal("schedule")),
                    },
                  ]
                : []),
              {
                label: "Reject bill…",
                danger: true,
                onSelect: () => setModal("reject"),
              },
            ]}
          />
        ) : null}
      </div>
      <SegmentedControl
        className="lg:hidden"
        aria-label="Bill view"
        value={tab}
        onChange={setTab}
        segments={[
          { value: "details", label: "Details" },
          { value: "original", label: "Original" },
        ]}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className={cn(tab !== "details" && "max-lg:hidden")}>
          {details}
        </div>
        <div
          className={cn(
            "rounded-card bg-sunken p-3",
            tab !== "original" && "max-lg:hidden",
          )}
        >
          {original}
        </div>
      </div>
      {canEdit && (primary || Object.keys(form).length) ? (
        <div className="sticky bottom-0 mt-auto -mx-1 flex flex-wrap gap-2 border-t border-line bg-surface px-1 pt-3 pb-1">
          <Button
            variant="outline"
            disabled={busy || !Object.keys(form).length}
            onClick={() =>
              act(
                () => financeApi.saveBill(b.id, {}),
                `${b.supplierRef ?? b.ref} saved.`,
              ).then(() => setForm({}))
            }
          >
            Save
          </Button>
          {b.status === "approved" && !b.scheduledFor ? (
            <Button
              variant="outline"
              className="max-sm:hidden"
              onClick={() => (
                setWhen(b.dueDate < today() ? today() : b.dueDate),
                setModal("schedule")
              )}
            >
              Schedule for{" "}
              {formatDate(b.dueDate < today() ? today() : b.dueDate, "short")}
            </Button>
          ) : null}
          {primary ? (
            <Button
              className="ml-auto max-sm:flex-1"
              disabled={busy || (lowDue && b.status === "draft")}
              title={lowDue ? "Confirm the due date first" : undefined}
              onClick={() =>
                direct && canPay ? setModal("pay") : approvePay()
              }
            >
              <SendIcon /> {primary}
            </Button>
          ) : null}
          {lowDue && primary ? (
            <p className="w-full text-right text-xs text-warning">
              Confirm the due date first.
            </p>
          ) : null}
        </div>
      ) : null}

      <Modal
        open={modal === "pay"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title={`Pay ${formatRWF(total, true)} to ${b.supplierName}?`}
        description={`From ${fromAcc?.name} (balance ${formatRWF(accountBalance(db, payFrom), true)}). The bill is ${b.status === "draft" ? "approved and " : ""}paid now.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(undefined)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={approvePay}>
              Pay now
            </Button>
          </>
        }
      >
        {fromAcc && accountBalance(db, payFrom) < total ? (
          <Callout tone="warning">
            Insufficient funds in {fromAcc.name}. Choose another account.
          </Callout>
        ) : (
          <p className="text-sm text-ink-3">
            A transfer reference is created and the bill moves to Paid.
          </p>
        )}
      </Modal>
      <Modal
        open={modal === "schedule"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title="Schedule payment"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(undefined)}>
              Cancel
            </Button>
            <Button
              disabled={busy || !when}
              onClick={() =>
                act(
                  () => financeApi.scheduleBill(b.id, when, payFrom),
                  `Scheduled for ${formatDate(when, "medium")} from ${fromAcc?.name}.`,
                )
              }
            >
              Schedule
            </Button>
          </>
        }
      >
        <FormField label="Pay on" htmlFor="b-when">
          <Input
            id="b-when"
            type="date"
            min={today()}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </FormField>
      </Modal>
      <Modal
        open={modal === "reject"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title={`Reject ${b.supplierRef ?? b.ref}?`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(undefined)}>
              Keep bill
            </Button>
            <Button
              variant="destructive"
              disabled={busy || !reason.trim()}
              onClick={async () => {
                const r = (await act(() =>
                  financeApi.rejectBill(b.id, reason, notifySupplier),
                )) as { token: string } | undefined;
                if (r) {
                  toastUndo(
                    `Bill rejected${notifySupplier ? " — supplier notified" : ""}.`,
                    () => financeApi.undoFinance(r.token),
                  );
                  onDone();
                }
              }}
            >
              Reject bill
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Reason" htmlFor="b-reason" required>
            <Textarea
              id="b-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Wrong amount; duplicate of an earlier bill"
            />
          </FormField>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={notifySupplier}
              onCheckedChange={setNotifySupplier}
            />{" "}
            Notify supplier
          </label>
        </div>
      </Modal>
    </div>
  );
}
