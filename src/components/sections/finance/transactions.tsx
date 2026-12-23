"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckCircle2Icon,
  FileTextIcon,
  PlusIcon,
  ScaleIcon,
  SparklesIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { SummaryStrip } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState,
} from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { PeriodLockBanner } from "@/components/sections/shared/checklists";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { MonoRef } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { KeyValueRow } from "@/components/ui/rows";
import { financeApi, useQuery } from "@/data/api";
import { IS_API } from "@/data/api/source";
import { useCursorList } from "@/hooks/use-cursor-list";
import type { SplitPart } from "@/data/api/finance";
import { periodEnd, periodStart, today, periodOf } from "@/data/clock";
import {
  ledgerName,
  monthLabel,
  txStatus,
  type TxView,
} from "@/data/selectors/finance-views";
import type { DepartmentId } from "@/domain/common";
import type { Transaction } from "@/domain/finance";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF, formatSignedRWF } from "@/lib/format";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { guardPanel } from "@/lib/panel-guard";
import { cn } from "@/lib/utils";
import {
  categoryOptions,
  DEPT_OPTIONS,
  SimpleSelect,
  TxStatusChip,
  usePhoneMoney, useFinanceRefs } from "./parts";

const VIEWS = [
  "all",
  "income",
  "expense",
  "needs-category",
  "unmatched",
] as const;
const VIEW_LABEL: Record<TxView, string> = {
  all: "All",
  income: "Income",
  expense: "Expenses",
  "needs-category": "Needs category",
  unmatched: "Unmatched",
};
const SPEC = {
  view: { ...parseAsEnum(VIEWS), default: "all" as TxView },
  from: { ...parseAsString, default: periodStart(periodOf(today())) },
  to: { ...parseAsString, default: periodEnd(periodOf(today())) },
  account: { ...parseAsString, default: "" },
  dept: { ...parseAsString, default: "" },
  category: { ...parseAsString, default: "" },
  q: { ...parseAsString, default: "" },
  tx: { ...parseAsString, default: "", history: "push" as const },
};
const col = createColumnHelper<typeof dataTableFeatures, Transaction>();
const dayLabel = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
const Amount = ({ t, className }: { t: Transaction; className?: string }) => (
  <span
    className={cn(
      "font-semibold whitespace-nowrap tabular-nums",
      t.direction === "in" ? "text-success" : "text-ink",
      className,
    )}
  >
    {formatSignedRWF(t.direction === "in" ? t.amount : -t.amount)}
  </span>
);

/** S39 one ledger of money in and out, with the match/categorise panel (?tx=). */
export function TransactionsPage() {
  const [q, setQ] = useQueryStates(SPEC);
  const { money } = usePhoneMoney();
  const [txDirty, setTxDirty] = useState(false);
  const db = useFinanceRefs();
  const list = useCursorList(
    async (f: Parameters<typeof financeApi.getTransactions>[0]) => {
      const r = await financeApi.getTransactions(f);
      return { ...r, items: r.rows };
    },
    {
      view: q.view,
      from: q.from,
      to: q.to,
      account: q.account || undefined,
      dept: q.dept || undefined,
      category: q.category || undefined,
      q: q.q,
    },
    40,
  );
  const data = list;
  // The hook types pages generically; this one also carries counts and totals.
  const d = data.data as
    | Awaited<ReturnType<typeof financeApi.getTransactions>>
    | undefined;
  const rows = useMemo(() => d?.rows ?? [], [d]);
  const accountName = (id: string) =>
    db.accounts.find((a) => a.id === id)?.name ?? "";
  const openIdx = rows.findIndex((t) => t.ref === q.tx);
  const queue = rows.filter((t) => t.status === "pending");

  // J/K or arrow keys move between rows while the panel is open.
  useEffect(() => {
    if (!q.tx) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).closest(
          "input,textarea,[role=combobox],[role=listbox]",
        )
      )
        return;
      const step =
        e.key === "j" || e.key === "ArrowDown"
          ? 1
          : e.key === "k" || e.key === "ArrowUp"
            ? -1
            : 0;
      const next = rows[openIdx + step];
      if (step && next) {
        e.preventDefault();
        setQ({ tx: next.ref });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q.tx, openIdx, rows, setQ]);

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor("date", {
          header: "Date",
          cell: (c) => (
            <span className="whitespace-nowrap text-ink-3">
              {formatDate(c.getValue(), "short")}
            </span>
          ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor("description", {
          enableSorting: false,
          header: "Description",
          cell: (c) => (
            <span className="block min-w-48">
              <span className="block font-medium">{c.getValue()}</span>
              <span className="block text-xs text-ink-4">
                {c.row.original.counterparty} ·{" "}
                <span className="font-mono">{c.row.original.ref}</span>
              </span>
            </span>
          ),
        }),
        col.accessor("departmentId", {
          enableSorting: false,
          header: "Department",
          cell: (c) =>
            c.row.original.ledgerCode ? (
              <button
                type="button"
                onClick={(e) => (
                  e.stopPropagation(),
                  setQ({ dept: c.getValue() })
                )}
                aria-label={`Filter by ${c.getValue()}`}
              >
                <DepartmentChip department={c.getValue()} />
              </button>
            ) : (
              <span aria-label="No department yet">—</span>
            ),
          meta: { hideBelow: "xl" },
        }),
        col.accessor("ledgerCode", {
          enableSorting: false,
          header: "Category",
          cell: (c) =>
            c.getValue() ? (
              <span className="text-ink-2">{ledgerName(db, c.getValue())}</span>
            ) : (
              <Chip tone="warning">Needs category</Chip>
            ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor("accountId", {
          enableSorting: false,
          header: "Account",
          cell: (c) => (
            <span className="whitespace-nowrap text-ink-3">
              {accountName(c.getValue())}
            </span>
          ),
          meta: { hideBelow: "xl" },
        }),
        col.accessor("amount", {
          id: "amount",
          header: "Amount",
          cell: (c) => <Amount t={c.row.original} />,
          meta: { numeric: true },
        }),
        col.display({
          id: "status",
          header: "Status",
          cell: (c) => <TxStatusChip status={txStatus(c.row.original)} />,
        }),
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- names come from the live db snapshot
    [db, setQ],
  );
  const range =
    q.from && q.to
      ? `${formatDate(q.from, "short")} – ${formatDate(q.to, "medium")}`
      : "";
  const isMonth =
    q.from === periodStart(periodOf(q.from)) &&
    q.to === periodEnd(periodOf(q.from));

  return (
    <ListPage
      title="Transactions"
      description={
        d
          ? `${isMonth ? monthLabel(periodOf(q.from)) : range} · ${d.counts.all} transactions · ${d.counts["needs-category"]} need a category`
          : "Every movement of money in and out"
      }
      error={data.error && !d ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <ExportMenu
          title="Transactions"
          module="transactions"
          noun="transactions"
          rows={rows}
          columns={[
            { header: "Ref", value: (t) => t.ref },
            { header: "Date", value: (t) => t.date },
            { header: "Description", value: (t) => t.description },
            { header: "Counterparty", value: (t) => t.counterparty },
            { header: "Department", value: (t) => t.departmentId },
            { header: "Category", value: (t) => ledgerName(db, t.ledgerCode) },
            { header: "Account", value: (t) => accountName(t.accountId) },
            {
              header: "Amount",
              value: (t) => (t.direction === "in" ? t.amount : -t.amount),
            },
          ]}
        />
      }
      kpis={
        d ? (
          <SummaryStrip className="max-md:flex-row max-md:[&>div]:min-w-0 max-md:[&>div]:border-t-0 max-md:[&>div]:px-3">
            {[
              {
                label: "In",
                v: d.totals.in,
                icon: <ArrowDownLeftIcon className="size-4 text-success" />,
              },
              {
                label: "Out",
                v: d.totals.out,
                icon: <ArrowUpRightIcon className="size-4 text-danger" />,
              },
              {
                label: "Net",
                v: d.totals.net,
                icon: <ScaleIcon className="size-4 text-ink-3" />,
              },
            ].map((x) => (
              <div key={x.label}>
                <p className="flex items-center gap-1.5 text-sm text-ink-3">
                  {x.icon}
                  {x.label}
                </p>
                <p
                  className={cn(
                    "text-lg font-semibold tabular-nums md:text-2xl",
                    x.label === "Net" && x.v < 0 && "text-danger",
                  )}
                >
                  {money(x.v)}
                </p>
              </div>
            ))}
          </SummaryStrip>
        ) : undefined
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Description, payer or ref",
          }}
          chips={{
            options: VIEWS.map((v) => ({
              value: v,
              label: VIEW_LABEL[v],
              count: d?.counts[v],
              tone: v === "needs-category" ? ("warning" as const) : undefined,
            })),
            value: q.view,
            onChange: (v) => setQ({ view: v }),
            label: "View",
          }}
          filters={[
            {
              key: "account",
              label: "Account",
              options: db.accounts.map((a) => ({ value: a.id, label: a.name })),
              value: q.account ? [q.account] : [],
              onChange: (v) => setQ({ account: v.at(-1) ?? "" }),
            },
            {
              key: "dept",
              label: "Department",
              options: DEPT_OPTIONS,
              value: q.dept ? [q.dept] : [],
              onChange: (v) => setQ({ dept: v.at(-1) ?? "" }),
            },
            {
              key: "category",
              label: "Category",
              options: categoryOptions(db),
              value: q.category ? [q.category] : [],
              onChange: (v) => setQ({ category: v.at(-1) ?? "" }),
            },
          ]}
          exportMenu={
            <DateRangePicker
              value={{
                from: new Date(`${q.from}T12:00:00`),
                to: new Date(`${q.to}T12:00:00`),
              }}
              onChange={(r) =>
                r?.from &&
                setQ({ from: toIso(r.from), to: toIso(r.to ?? r.from) })
              }
            />
          }
          resultCount={d ? rows.length : undefined}
          noun="transactions"
        />
      }
      panel={
        q.tx ? (
          <SidePanel
            open
            size="md"
            fullPageOnMobile
            dirty={txDirty}
            onOpenChange={(o) => !o && setQ({ tx: "" })}
            title={<span className="sr-only">Transaction {q.tx}</span>}
          >
            <TransactionBody
              key={q.tx}
              txRef={q.tx}
              onDirty={setTxDirty}
              left={queue.length}
              onNext={() => {
                const next =
                  queue.find((t) => t.ref !== q.tx) ?? rows[openIdx + 1];
                setQ({ tx: next?.ref ?? "" });
              }}
            />
          </SidePanel>
        ) : null
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(t) => t.id}
        loading={data.loading && !d}
        skeletonRows={8}
        groupBy={(t) => dayLabel(t.date)}
        onRowClick={(t) => guardPanel(() => setQ({ tx: t.ref }))}
        activeRowId={rows[openIdx]?.id}
        rowTone={(t) => (t.status === "pending" ? "warning" : undefined)}
        pageSize={IS_API ? undefined : 40}
        cursor={list.table.cursor}
        caption="Transactions"
        mobileCard={(t) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0 font-medium">{t.description}</span>
              <Amount t={t} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-4">
              {t.ledgerCode ? (
                <DepartmentChip department={t.departmentId} />
              ) : (
                <Chip tone="warning">Needs category</Chip>
              )}
              <span>{accountName(t.accountId)}</span>
              <span className="ml-auto">
                <TxStatusChip status={txStatus(t)} />
              </span>
            </div>
          </div>
        )}
        empty={
          q.view === "needs-category" ? (
            <EmptyState
              icon={<CheckCircle2Icon />}
              title="All caught up — every transaction has a category."
            />
          ) : (
            <NoResultsState
              title={`No transactions in ${range}.`}
              description="Try another date range."
              onClear={() =>
                setQ({
                  view: "all",
                  account: "",
                  dept: "",
                  category: "",
                  q: "",
                  from: null,
                  to: null,
                })
              }
            />
          )
        }
      />
      {d ? (
        <p className="text-right text-sm text-ink-3 tabular-nums">
          Shown: in{" "}
          <strong className="text-ink">{formatRWF(d.totals.in)}</strong> · out{" "}
          <strong className="text-ink">{formatRWF(d.totals.out)}</strong> · net
          of filtered rows{" "}
          <strong className="text-ink">{formatRWF(d.totals.net, true)}</strong>
        </p>
      ) : null}
    </ListPage>
  );
}
const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Detail, match suggestion, manual categorise and booking preview for one transaction. */
export function TransactionBody({
  txRef,
  onNext,
  left = 0,
  onDirty,
}: {
  txRef: string;
  onNext?: () => void;
  left?: number;
  /** Unsaved manual categorisation, for the panel's "Discard changes?" guard. */
  onDirty?: (dirty: boolean) => void;
}) {
  const db = useFinanceRefs();
  const t = useQuery(() => financeApi.getTransaction(txRef), [txRef]);
  const canEdit = useCan("transactions", "edit");
  const [pick, setPick] = useState<string>();
  const [showAll, setShowAll] = useState(false);
  const [manual, setManual] = useState<{
    ledgerCode: string;
    departmentId: DepartmentId | "";
  }>();
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<"split" | "transfer" | "exclude">();
  // Dirty only when the manual pick differs from what's booked (opening the section isn't a change).
  const booked = t.data?.tx;
  const changed =
    !!manual &&
    !!booked &&
    (manual.ledgerCode !== booked.ledgerCode ||
      manual.departmentId !== (booked.ledgerCode ? booked.departmentId : ""));
  useEffect(() => onDirty?.(changed), [changed, onDirty]);
  const v = t.data;
  if (t.error && !v)
    return (
      <ErrorState
        title="Couldn't load this transaction."
        description={errorText(t.error)}
        onRetry={t.retry}
      />
    );
  if (!v) return <LinesSkeleton rows={7} />;
  const { tx, account, candidates, linked, pair, locked } = v;
  const open = tx.status === "pending";
  const readOnly = !canEdit || locked || tx.status === "void";
  const chosen = candidates.find(
    (c) => c.invoice.id === (pick ?? candidates[0]?.invoice.id),
  );
  const form = manual ?? {
    ledgerCode: tx.ledgerCode,
    departmentId: tx.ledgerCode ? tx.departmentId : ("" as const),
  };
  const usingManual = !!manual || !chosen;
  const signed = tx.direction === "in" ? tx.amount : -tx.amount;

  const run = async (
    fn: () => Promise<{ token: string }>,
    msg: string,
    next = true,
  ) => {
    setBusy(true);
    try {
      const r = await fn();
      toastUndo(msg, () => financeApi.undoFinance(r.token));
      setManual(undefined);
      setPick(undefined);
      if (next) onNext?.();
    } catch (e) {
      notify.error("Couldn't save the match. Nothing was changed.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  const commit = () => {
    if (!usingManual && chosen)
      return run(
        () => financeApi.matchTransaction(tx.id, chosen.invoice.id),
        `Matched to ${chosen.invoice.ref} — invoice marked paid.`,
      );
    if (!form.ledgerCode) return notify.error("Pick a category.");
    if (!form.departmentId) return notify.error("Pick a department.");
    return run(
      () =>
        financeApi.categoriseTransaction(tx.id, {
          ledgerCode: form.ledgerCode,
          departmentId: form.departmentId as DepartmentId,
        }),
      `Booked as ${ledgerName(db, form.ledgerCode)}.`,
    );
  };

  return (
    <div className="flex min-h-full flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-4">Transaction</p>
          <p
            className={cn(
              "text-[clamp(1.5rem,4vw,2rem)] leading-tight font-semibold tabular-nums",
              signed > 0 ? "text-success" : "text-ink",
            )}
          >
            {formatSignedRWF(signed)} RWF
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tx.ledgerCode ? (
              <Chip tone="neutral">{ledgerName(db, tx.ledgerCode)}</Chip>
            ) : (
              <Chip tone="warning">Needs category</Chip>
            )}
            <TxStatusChip status={txStatus(tx)} />
            {tx.status === "void" ? <Chip tone="danger">Excluded</Chip> : null}
          </div>
        </div>
        {!readOnly ? (
          <ActionMenu
            label="More actions"
            items={[
              { label: "Split transaction", onSelect: () => setModal("split") },
              {
                label: "Mark as transfer",
                onSelect: () => setModal("transfer"),
              },
              {
                label: "Exclude (personal / duplicate)",
                danger: true,
                onSelect: () => setModal("exclude"),
              },
            ]}
          />
        ) : null}
      </div>
      {locked ? <PeriodLockBanner period={periodOf(tx.date)} /> : null}
      <dl className="divide-y divide-divider">
        <KeyValueRow label="Date">
          {formatDate(tx.createdAt, "datetime")}
        </KeyValueRow>
        <KeyValueRow label="Reference">
          <MonoRef value={tx.reference} copy />
        </KeyValueRow>
        <KeyValueRow label={tx.direction === "in" ? "From" : "To"}>
          {tx.counterparty}
        </KeyValueRow>
        <KeyValueRow label="Message">{tx.description}</KeyValueRow>
        <KeyValueRow label="Account">
          {account.name}{" "}
          <span className="text-ink-4">{account.numberMasked}</span>
        </KeyValueRow>
        {tx.ledgerCode ? (
          <KeyValueRow label="Department">
            <DepartmentChip department={tx.departmentId} />
          </KeyValueRow>
        ) : null}
        {linked ? (
          <KeyValueRow label="Paid invoice">
            <Link
              className="text-brand-ink hover:underline"
              href={`/finance/invoices/${linked.ref}`}
            >
              {linked.ref}
            </Link>
          </KeyValueRow>
        ) : null}
        {pair ? (
          <KeyValueRow label="Other leg">
            <Link
              className="text-brand-ink hover:underline"
              href={`/finance/transactions?tx=${pair.ref}`}
            >
              {pair.ref}
            </Link>
          </KeyValueRow>
        ) : null}
      </dl>

      {open && !readOnly ? (
        <>
          {chosen ? (
            <section
              aria-label="Best match"
              className={cn(
                "rounded-card border p-4",
                usingManual
                  ? "border-line opacity-70"
                  : "border-brand bg-brand-tint/40",
              )}
            >
              <Chip tone="success">
                <SparklesIcon className="size-3" />{" "}
                {chosen === candidates[0] ? "Best match" : "Selected"} ·{" "}
                {chosen.confidence}%
              </Chip>
              <div className="mt-3 flex gap-3">
                <FileTextIcon
                  className="mt-0.5 size-5 shrink-0 text-ink-3"
                  aria-hidden
                />
                <div className="min-w-0">
                  <p className="font-medium">
                    Invoice {chosen.invoice.ref} ·{" "}
                    {chosen.invoice.customer.name}
                  </p>
                  <p className="text-sm text-ink-3">
                    {chosen.invoice.lines[0]?.description} · due{" "}
                    {formatDate(chosen.invoice.dueDate, "short")} ·{" "}
                    {formatRWF(chosen.total)}
                  </p>
                  <ul className="mt-2 flex flex-col gap-1 text-sm">
                    {chosen.reasons.map((r) => (
                      <li key={r.label} className="flex items-center gap-2">
                        {r.ok ? (
                          <CheckCircle2Icon
                            className="size-4 text-success"
                            aria-hidden
                          />
                        ) : (
                          <XCircleIcon
                            className="size-4 text-ink-4"
                            aria-hidden
                          />
                        )}
                        <span className={r.ok ? "" : "text-ink-4"}>
                          {r.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  variant={usingManual ? "outline" : "secondary"}
                  onClick={() => setManual(undefined)}
                  aria-pressed={!usingManual}
                >
                  {usingManual ? "Select" : "Selected"}
                </Button>
                {candidates.length > 1 ? (
                  <Button
                    size="sm"
                    variant="link"
                    onClick={() => setShowAll((s) => !s)}
                  >
                    {showAll
                      ? "Hide other matches"
                      : `See ${candidates.length - 1} other match${candidates.length > 2 ? "es" : ""}`}{" "}
                    <ArrowRightIcon />
                  </Button>
                ) : null}
              </div>
              {showAll ? (
                <RadioGroup
                  className="mt-3"
                  value={chosen.invoice.id}
                  onValueChange={(id) => (setPick(id), setManual(undefined))}
                  aria-label="Pick the invoice"
                >
                  {candidates.map((c) => (
                    <label
                      key={c.invoice.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <RadioGroupItem value={c.invoice.id} />
                      <span className="font-mono">{c.invoice.ref}</span>{" "}
                      {c.invoice.customer.name} · {formatRWF(c.total)}{" "}
                      <span className="text-ink-4">({c.confidence}%)</span>
                    </label>
                  ))}
                </RadioGroup>
              ) : null}
            </section>
          ) : tx.direction === "in" ? (
            <Callout tone="info">
              No likely match. Categorise it manually or search invoices.
            </Callout>
          ) : null}
        </>
      ) : null}

      {!readOnly && tx.status !== "void" && !tx.transferId ? (
        <Collapsible
          open={usingManual}
          onOpenChange={(o) => setManual(o ? form : undefined)}
        >
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              {open
                ? chosen
                  ? "Or categorise manually"
                  : "Categorise"
                : "Change category"}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 flex flex-col gap-3">
            <FormField label="Category" htmlFor="tx-cat" required>
              <SimpleSelect
                id="tx-cat"
                value={form.ledgerCode}
                onChange={(v) => setManual({ ...form, ledgerCode: v })}
                options={categoryOptions(
                  db,
                  tx.direction === "in" ? "income" : "expense",
                )}
                placeholder="Pick a category"
              />
            </FormField>
            <FormField label="Department" htmlFor="tx-dept" required>
              <SimpleSelect
                id="tx-dept"
                value={form.departmentId}
                onChange={(v) => setManual({ ...form, departmentId: v })}
                options={DEPT_OPTIONS}
                placeholder="Pick a department"
              />
            </FormField>
          </CollapsibleContent>
        </Collapsible>
      ) : null}

      {!readOnly && tx.status !== "void" ? (
        <section
          aria-label="Booking preview"
          className="rounded-card border border-line bg-sunken/50 p-4"
        >
          <h3 className="mb-2 text-sm font-semibold">Booking preview</h3>
          {!usingManual && chosen ? (
            <ul className="flex flex-col gap-1 text-sm">
              <li className="flex justify-between gap-2">
                <span>
                  Income ·{" "}
                  <DepartmentChip department={chosen.invoice.departmentId} />
                </span>
                <span className="font-semibold text-success tabular-nums">
                  {formatSignedRWF(tx.amount)}
                </span>
              </li>
              <li>Invoice {chosen.invoice.ref} becomes Paid</li>
              <li className="text-ink-3">
                Customer balance {formatRWF(chosen.total)} →{" "}
                {formatRWF(Math.max(0, chosen.total - tx.amount))} RWF
              </li>
            </ul>
          ) : (
            <p className="flex justify-between gap-2 text-sm">
              <span>
                {form.ledgerCode
                  ? `${ledgerName(db, form.ledgerCode)}${form.departmentId ? ` · ${DEPT_OPTIONS.find((o) => o.value === form.departmentId)?.label}` : ""}`
                  : "Pick a category to see the booking"}
              </span>
              <span className="font-semibold tabular-nums">
                {formatSignedRWF(signed)}
              </span>
            </p>
          )}
        </section>
      ) : null}

      {!readOnly && tx.status !== "void" ? (
        <div className="sticky bottom-0 mt-auto -mx-1 flex flex-wrap gap-2 border-t border-line bg-surface px-1 pt-3 pb-1">
          <Button
            variant="outline"
            className="max-sm:hidden"
            onClick={() => setModal("split")}
          >
            Split
          </Button>
          <Button
            variant="outline"
            className="max-sm:hidden"
            onClick={() => setModal("transfer")}
          >
            <ArrowLeftRightIcon /> Mark as transfer
          </Button>
          <Button
            className="ml-auto max-sm:flex-1"
            disabled={busy}
            onClick={commit}
          >
            {open
              ? `${!usingManual && chosen ? "Match" : "Save"} & next${left > 1 ? ` (${left - 1} left)` : ""}`
              : "Save category"}
          </Button>
        </div>
      ) : readOnly && !locked && tx.status !== "void" ? (
        <p className="text-sm text-ink-4">
          You can view this transaction. Finance books and matches it.
        </p>
      ) : null}

      {modal === "split" ? (
        <SplitModal
          tx={tx}
          onClose={() => setModal(undefined)}
          onDone={(token) => (
            setModal(undefined),
            toastUndo(`Split ${tx.ref}.`, () => financeApi.undoFinance(token))
          )}
        />
      ) : null}
      {modal === "transfer" ? (
        <TransferMarkModal
          tx={tx}
          onClose={() => setModal(undefined)}
          onDone={() => (setModal(undefined), onNext?.())}
        />
      ) : null}
      <ConfirmDialog
        open={modal === "exclude"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title={`Exclude ${tx.ref}?`}
        description="It stays visible here but no longer counts in balances or reports. Use it for personal or duplicate lines."
        confirmLabel="Exclude"
        danger
        onConfirm={() => (
          setModal(undefined),
          run(() => financeApi.excludeTransaction(tx.id), `Excluded ${tx.ref}.`)
        )}
      />
    </div>
  );
}

function SplitModal({
  tx,
  onClose,
  onDone,
}: {
  tx: Transaction;
  onClose: () => void;
  onDone: (token: string) => void;
}) {
  const db = useFinanceRefs();
  const half = Math.floor(tx.amount / 2);
  const [parts, setParts] = useState<SplitPart[]>([
    { amount: tx.amount - half, ledgerCode: "", departmentId: "admin" },
    { amount: half, ledgerCode: "", departmentId: "admin" },
  ]);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const err = financeApi.splitErrors(tx.amount, parts);
  const set = (i: number, p: Partial<SplitPart>) =>
    setParts((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const save = async () => {
    setTried(true);
    if (err) return;
    setBusy(true);
    try {
      const r = await financeApi.splitTransaction(tx.id, parts);
      onDone(r.token);
    } catch (e) {
      notify.error("Couldn't split the transaction.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title="Split transaction"
      description={`${formatRWF(tx.amount, true)} across categories or departments.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            Split into {parts.length}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {parts.map((p, i) => (
          <div
            key={i}
            className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[8rem_1fr_1fr]"
          >
            <MoneyField
              aria-label={`Part ${i + 1} amount`}
              value={p.amount}
              onChange={(v) => set(i, { amount: v ?? 0 })}
            />
            <SimpleSelect
              aria-label={`Part ${i + 1} category`}
              value={p.ledgerCode}
              onChange={(v) => set(i, { ledgerCode: v })}
              options={categoryOptions(
                db,
                tx.direction === "in" ? "income" : "expense",
              )}
              placeholder="Category"
            />
            <SimpleSelect
              aria-label={`Part ${i + 1} department`}
              value={p.departmentId}
              onChange={(v) => set(i, { departmentId: v })}
              options={DEPT_OPTIONS}
            />
          </div>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() =>
            setParts((ps) => [
              ...ps,
              { amount: 0, ledgerCode: "", departmentId: "admin" },
            ])
          }
        >
          <PlusIcon /> Add part
        </Button>
        {tried && err ? (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function TransferMarkModal({
  tx,
  onClose,
  onDone,
}: {
  tx: Transaction;
  onClose: () => void;
  onDone: () => void;
}) {
  const db = useFinanceRefs();
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!to) return notify.error("Pick the other account.");
    setBusy(true);
    try {
      const r = await financeApi.markAsTransfer(tx.id, to);
      toastUndo(
        `Marked as transfer between ${db.accounts.find((a) => a.id === tx.accountId)?.name} and ${r.counter}.`,
        () => financeApi.undoFinance(r.token),
      );
      onDone();
    } catch (e) {
      notify.error("Couldn't mark it as a transfer.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Mark as transfer"
      description="Money moved between two of our own accounts is not income or expense."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            Mark as transfer
          </Button>
        </>
      }
    >
      <FormField
        label={tx.direction === "in" ? "Came from" : "Went to"}
        htmlFor="trf-acc"
        required
        helper="We look for the opposite line within 3 days; if none, it's created."
      >
        <SimpleSelect
          id="trf-acc"
          value={to}
          onChange={setTo}
          options={db.accounts
            .filter((a) => a.id !== tx.accountId)
            .map((a) => ({ value: a.id, label: a.name }))}
          placeholder="Pick an account"
        />
      </FormField>
    </Modal>
  );
}

/** Direct load of /finance/transactions/[ref]: the same body as the panel, as a page. */
export function TransactionPage({ txRef }: { txRef: string }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Link
        href="/finance/transactions"
        className="text-sm text-ink-3 hover:text-ink"
      >
        ← Transactions
      </Link>
      <div className="rounded-card border border-line bg-surface p-5 shadow-xs">
        <TransactionBody txRef={txRef} />
      </div>
    </div>
  );
}
