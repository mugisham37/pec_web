"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  CheckCircle2Icon,
  DownloadIcon,
  LinkIcon,
  LockIcon,
  PlusIcon,
  UploadIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { Panel, SummaryStrip } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { PageHeader } from "@/components/blocks/entity-header";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Checkbox } from "@/components/ui/checkbox";
import { Callout } from "@/components/ui/feedback";
import { FilterChipGroup } from "@/components/ui/filters";
import { FormField } from "@/components/ui/form-field";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { financeApi, useQuery } from "@/data/api";
import { periodOf, today } from "@/data/clock";
import { monthLabel, type reconList } from "@/data/selectors/finance-views";
import type { DepartmentId } from "@/domain/common";
import type { BankStatementLine, Transaction } from "@/domain/finance";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF, formatSignedRWF } from "@/lib/format";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import {
  AccountIcon,
  categoryOptions,
  DEPT_OPTIONS,
  SimpleSelect, useFinanceRefs } from "./parts";

type ListRow = ReturnType<typeof reconList>[number];
const col = createColumnHelper<typeof dataTableFeatures, ListRow>();

/** S43 entry: every bank and wallet account with this month's reconciliation status. */
export function ReconciliationList() {
  const router = useRouter();
  const res = useQuery(() => financeApi.listReconciliations(), []);
  const period = periodOf(today());
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((r) => r.account.name, {
          id: "account",
          header: "Account",
          cell: (c) => (
            <span className="flex items-center gap-2.5">
              <AccountIcon
                kind={c.row.original.account.kind}
                className="size-8"
              />
              <span>
                <span className="block font-medium">{c.getValue()}</span>
                <span className="block text-xs text-ink-4">
                  {c.row.original.account.institution}{" "}
                  {c.row.original.account.numberMasked}
                </span>
              </span>
            </span>
          ),
        }),
        col.accessor((r) => r.balance, {
          id: "balance",
          header: "Books balance",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true, hideBelow: "md" },
        }),
        col.display({
          id: "status",
          header: monthLabel(period),
          cell: (c) => {
            const r = c.row.original;
            return r.rec?.status === "reconciled" ? (
              <Chip tone="success">
                <LockIcon className="size-3" /> Reconciled
              </Chip>
            ) : r.lines ? (
              <Chip tone="warning">{r.unmatched} unmatched</Chip>
            ) : (
              <Chip tone="neutral">No statement yet</Chip>
            );
          },
        }),
        col.accessor((r) => r.last?.period ?? "", {
          id: "last",
          header: "Last reconciled",
          cell: (c) => (c.getValue() ? monthLabel(c.getValue()) : "Never"),
          meta: { hideBelow: "lg" },
        }),
        col.display({
          id: "go",
          header: "",
          cell: (c) => (
            <Button size="sm" variant="outline" asChild>
              <Link
                href={`/finance/reconciliation/${c.row.original.account.slug}/${period}`}
              >
                {c.row.original.rec?.status === "reconciled"
                  ? "View"
                  : c.row.original.lines
                    ? "Continue"
                    : "Start"}
              </Link>
            </Button>
          ),
          meta: { numeric: true },
        }),
      ]),
    [period],
  );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Reconciliation"
        description="Match each bank and MoMo statement to the books until the difference is 0."
        actions={
          <Button variant="outline" asChild>
            <Link href={`/finance/close/${period}`}>Month-end close</Link>
          </Button>
        }
      />
      {res.error && !res.data ? (
        <ErrorState
          title="Couldn't load reconciliations."
          description={errorText(res.error)}
          onRetry={res.retry}
        />
      ) : (
        <DataTable
          data={res.data ?? []}
          columns={columns}
          getRowId={(r) => r.account.id}
          loading={res.loading && !res.data}
          onRowClick={(r) =>
            router.push(`/finance/reconciliation/${r.account.slug}/${period}`)
          }
          caption="Accounts to reconcile"
          mobileCard={(r) => (
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {r.account.name}
                </span>
                <span className="block text-xs text-ink-4">
                  Last: {r.last ? monthLabel(r.last.period) : "never"}
                </span>
              </span>
              {r.rec?.status === "reconciled" ? (
                <Chip tone="success">Reconciled</Chip>
              ) : r.lines ? (
                <Chip tone="warning">{r.unmatched} unmatched</Chip>
              ) : (
                <Chip tone="neutral">No statement</Chip>
              )}
            </div>
          )}
        />
      )}
    </div>
  );
}

const VIEWS = ["unmatched", "matched", "all"] as const;
type View = (typeof VIEWS)[number];
const SPEC = {
  view: { ...parseAsEnum(VIEWS), default: "unmatched" as View },
  q: { ...parseAsString, default: "" },
  side: {
    ...parseAsEnum(["bank", "books"] as const),
    default: "bank" as "bank" | "books",
  },
};

/** S43 workspace: statement vs books, match 1↔1, create entries for bank-only lines, finish at difference 0. */
export function ReconciliationWorkspace({
  accountSlug,
  period,
}: {
  accountSlug: string;
  period: string;
}) {
  const db = useFinanceRefs();
  const [q, setQ] = useQueryStates(SPEC);
  const res = useQuery(
    () => financeApi.getReconciliation(accountSlug, period),
    [accountSlug, period],
  );
  const canEdit = useCan("reconciliation", "edit");
  const [bankSel, setBankSel] = useState<string>();
  const [bookSel, setBookSel] = useState<string>();
  const [create, setCreate] = useState<BankStatementLine>();
  const [finish, setFinish] = useState(false);
  const [busy, setBusy] = useState(false);
  const w = res.data;
  if (res.error && !w)
    return (
      <ErrorState
        title="Couldn't load the reconciliation."
        description={errorText(res.error)}
        onRetry={res.retry}
      />
    );
  if (!w) return <LinesSkeleton rows={10} />;
  const acc = w.account;
  const title = `Reconcile ${acc.institution} – ${acc.name} ${acc.numberMasked}`;
  const done = w.rec?.status === "reconciled";
  const editable = canEdit && !done;
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) notify.success(ok);
      return r;
    } catch (e) {
      notify.error("Couldn't save that.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const header = (
    <PageHeader
      back={{ href: "/finance/reconciliation", label: "Reconciliation" }}
      title={title}
      description={
        w.empty
          ? `${monthLabel(period)} · no statement imported`
          : `Statement ${formatDate(w.start, "short")}–${formatDate(w.end, "medium")} · ${w.lines.length} lines`
      }
      actions={
        <>
          {done ? (
            <Chip tone="success">
              <LockIcon className="size-3" /> Locked
            </Chip>
          ) : null}
          {editable && w.empty ? (
            <Button
              onClick={() =>
                run(
                  () => financeApi.importStatement(acc.id, period),
                  `Imported ${acc.name} statement for ${monthLabel(period)}.`,
                )
              }
              disabled={busy}
            >
              <UploadIcon /> Import statement
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link href="/finance/reconciliation">
              {editable ? "Save & exit" : "Back"}
            </Link>
          </Button>
        </>
      }
    />
  );
  if (w.empty)
    return (
      <div className="flex flex-col gap-5">
        {header}
        <EmptyState
          icon={<UploadIcon />}
          title={`Import a statement from ${acc.institution} to start.`}
          description="CSV, OFX or PDF. Lines that match the books are paired automatically."
          action={
            editable ? (
              <Button
                onClick={() =>
                  run(
                    () => financeApi.importStatement(acc.id, period),
                    "Statement imported.",
                  )
                }
              >
                Import statement
              </Button>
            ) : undefined
          }
        />
      </div>
    );

  const needle = q.q.trim().toLowerCase();
  const matchedTx = new Set(
    w.lines.map((l) => l.matchedTransactionId).filter(Boolean),
  );
  const show = <T extends { description: string }>(
    rows: T[],
    isMatched: (r: T) => boolean,
  ) =>
    rows.filter(
      (r) =>
        (q.view === "all" || (q.view === "matched") === isMatched(r)) &&
        (!needle || r.description.toLowerCase().includes(needle)),
    );
  const bankRows = show(w.lines, (l) => !!l.matchedTransactionId);
  const bookRows = show(w.books, (t) => matchedTx.has(t.id));
  const pctMatched = w.lines.length ? w.matched / w.lines.length : 0;
  const bankLine = w.lines.find((l) => l.id === bankSel);
  const bookTx = w.books.find((t) => t.id === bookSel);
  const pairDiff =
    bankLine && bookTx
      ? bankLine.amount -
        (bookTx.direction === "in" ? bookTx.amount : -bookTx.amount)
      : undefined;
  const ok = w.difference === 0 && !w.unmatchedBank.length;
  const hint = ok
    ? "Everything matches. You can finish."
    : w.unmatchedBank.length
      ? `Create the ${w.unmatchedBank.length} missing bank ${w.unmatchedBank.length === 1 ? "entry" : "entries"} to reach 0.`
      : "Match the remaining lines to reach 0.";

  const bankTable = (
    <LineTable
      title="Bank statement"
      rows={bankRows.map((l) => ({
        id: l.id,
        date: l.date,
        description: l.description,
        amount: l.amount,
        matched: !!l.matchedTransactionId,
        link: w.books.find((t) => t.id === l.matchedTransactionId)?.ref,
      }))}
      selected={bankSel}
      onSelect={(id) => setBankSel(id === bankSel ? undefined : id)}
      empty={
        q.view === "unmatched" ? "Every bank line is matched." : "No lines."
      }
      action={(r) =>
        editable ? (
          r.matched ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => (
                e.stopPropagation(),
                run(() => financeApi.unmatchStatementLine(r.id, w.lines.find((l) => l.id === r.id)?.matchedTransactionId)).then(
                  (x) =>
                    x &&
                    toastUndo("Unmatched 1 line.", () =>
                      financeApi.undoFinance((x as { token: string }).token),
                    ),
                )
              )}
            >
              Unmatch
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => (
                e.stopPropagation(),
                setCreate(w.lines.find((l) => l.id === r.id))
              )}
            >
              <PlusIcon /> Create entry
            </Button>
          )
        ) : null
      }
      badge={(r) =>
        r.matched ? null : <Chip tone="warning">Not in books</Chip>
      }
    />
  );
  const booksTable = (
    <LineTable
      title="PEC books"
      rows={bookRows.map((t: Transaction) => ({
        id: t.id,
        date: t.date,
        description: `${t.description} – ${t.counterparty}`,
        amount: t.direction === "in" ? t.amount : -t.amount,
        matched: matchedTx.has(t.id),
        link: matchedTx.has(t.id) ? t.ref : undefined,
      }))}
      selected={bookSel}
      onSelect={(id) => setBookSel(id === bookSel ? undefined : id)}
      empty={
        q.view === "unmatched"
          ? "Nothing outstanding in the books."
          : "No lines."
      }
      badge={(r) => (r.matched ? null : <Chip tone="info">Outstanding</Chip>)}
    />
  );

  return (
    <div className="flex flex-col gap-5 pb-2">
      {header}
      <div>
        <p className="mb-1.5 flex justify-between text-sm font-medium">
          <span>
            {w.matched} of {w.lines.length} matched
          </span>
          <span className="tabular-nums">{Math.round(pctMatched * 100)}%</span>
        </p>
        <ProgressBar
          segments={[
            { value: pctMatched, tone: "success", label: "Matched" },
            { value: 1 - pctMatched, tone: "warning", label: "To match" },
          ]}
          label={`${w.matched} of ${w.lines.length} lines matched`}
        />
      </div>
      <SummaryStrip
        operators={[null, "equals", null, null]}
        className="lg:[&>div]:px-4"
      >
        <Stat label="Statement closing" value={formatRWF(w.closing)} />
        <Stat
          label="Outstanding in books"
          value={formatSignedRWF(w.outstandingSum)}
        />
        <Stat label="Adjusted bank" value={formatRWF(w.adjusted)} />
        <Stat label="Books balance" value={formatRWF(w.booksBalance)} />
        <div>
          <p className="text-sm text-ink-3">Difference</p>
          <p className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "text-xl font-semibold tabular-nums",
                w.difference ? "text-warning" : "text-success",
              )}
            >
              {formatRWF(w.difference)}
            </span>
            {w.difference ? (
              <Chip tone="warning">Must be 0</Chip>
            ) : (
              <Chip tone="success">Matches</Chip>
            )}
          </p>
        </div>
      </SummaryStrip>
      {done ? (
        <Callout tone="success">
          Reconciled and locked. Matched lines in this period can no longer
          change.
        </Callout>
      ) : (
        <Callout tone={ok ? "success" : "info"}>{hint}</Callout>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <FilterChipGroup
          options={VIEWS.map((v) => ({
            value: v,
            label:
              v === "unmatched"
                ? "Unmatched"
                : v === "matched"
                  ? "Matched"
                  : "All",
            count:
              v === "unmatched"
                ? w.unmatchedBank.length + w.outstanding.length
                : v === "matched"
                  ? w.matched
                  : w.lines.length + w.books.length,
          }))}
          value={q.view}
          onChange={(v) => setQ({ view: v })}
        />
        <SearchInput
          value={q.q}
          onChange={(e) => setQ({ q: e.target.value })}
          placeholder="Search lines"
          className="min-w-0 flex-1 sm:max-w-sm"
        />
      </div>
      {bankLine && bookTx && editable ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-card border border-brand bg-brand-tint px-4 py-3 text-sm"
        >
          <LinkIcon className="size-4" aria-hidden />
          <span>
            Match 1 ↔ 1 · difference{" "}
            <strong className="tabular-nums">
              {formatRWF(Math.abs(pairDiff ?? 0))}
            </strong>
          </span>
          <Button
            size="sm"
            className="ml-auto"
            disabled={busy || pairDiff !== 0}
            onClick={() =>
              run(
                () => financeApi.matchStatementLine(bankLine.id, bookTx.id),
                "Matched 1 line.",
              ).then(() => (setBankSel(undefined), setBookSel(undefined)))
            }
          >
            Match
          </Button>
          {pairDiff ? (
            <span className="w-full text-danger">
              Matched amounts differ by {formatRWF(Math.abs(pairDiff))} RWF —
              create an adjustment or pick other lines.
            </span>
          ) : null}
        </div>
      ) : null}
      <SegmentedControl
        className="lg:hidden"
        aria-label="Side"
        value={q.side}
        onChange={(v) => setQ({ side: v })}
        segments={[
          { value: "bank", label: `Bank (${bankRows.length})` },
          { value: "books", label: `Books (${bookRows.length})` },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(q.side !== "bank" && "max-lg:hidden")}>
          {bankTable}
        </div>
        <div className={cn(q.side !== "books" && "max-lg:hidden")}>
          {booksTable}
        </div>
      </div>
      <div className="sticky bottom-(--bottom-nav) z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <span className="text-sm text-ink-3 max-sm:w-full">
          {w.lastDone
            ? `Last reconciled: ${monthLabel(w.lastDone.period)}${w.lastBy ? ` by ${w.lastBy}` : ""}`
            : "Not reconciled before"}
        </span>
        <Button
          variant="outline"
          className="ml-auto max-sm:hidden"
          onClick={() =>
            notify
              .promise(new Promise((r) => setTimeout(r, 700)), {
                loading: "Preparing report…",
                success: "Report ready.",
                error: "Export failed — try again.",
              })
              .then(() => window.print())
          }
        >
          <DownloadIcon /> Export report
        </Button>
        {editable ? (
          <div className="flex flex-col items-end gap-0.5 max-sm:w-full">
            <Button
              className="max-sm:w-full"
              disabled={!ok}
              onClick={() => setFinish(true)}
            >
              <CheckCircle2Icon /> Finish reconciliation
            </Button>
            {!ok ? (
              <span className="text-xs text-ink-4">
                Difference must be 0 and every bank line matched.
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {create ? (
        <CreateEntryModal
          line={create}
          db={db}
          onClose={() => setCreate(undefined)}
        />
      ) : null}
      <ConfirmDialog
        open={finish}
        onOpenChange={setFinish}
        title={`Finish reconciliation to ${formatDate(w.end, "medium")}?`}
        description="Matched transactions in this period will be locked."
        confirmLabel="Finish"
        loading={busy}
        onConfirm={() =>
          run(
            () => financeApi.finishReconciliation(acc.id, period),
            "Reconciliation finished — difference 0.",
          ).then(() => setFinish(false))
        }
      />
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div>
    <p className="text-sm text-ink-3">{label}</p>
    <p className="text-xl font-semibold tabular-nums">{value}</p>
  </div>
);

type LineRow = {
  id: string;
  date: string;
  description: string;
  amount: number;
  matched: boolean;
  link?: string;
};
function LineTable({
  title,
  rows,
  selected,
  onSelect,
  action,
  badge,
  empty,
}: {
  title: string;
  rows: LineRow[];
  selected?: string;
  onSelect: (id: string) => void;
  action?: (r: LineRow) => React.ReactNode;
  badge: (r: LineRow) => React.ReactNode;
  empty: string;
}) {
  return (
    <Panel title={title} bodyClassName="p-0">
      {rows.length ? (
        <ul className="max-h-[60vh] divide-y divide-divider overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id}>
              <div
                role="button"
                tabIndex={0}
                aria-pressed={selected === r.id}
                onClick={() => !r.matched && onSelect(r.id)}
                onKeyDown={(e) =>
                  (e.key === "Enter" || e.key === " ") &&
                  !r.matched &&
                  (e.preventDefault(), onSelect(r.id))
                }
                className={cn(
                  "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm outline-none focus-visible:bg-sunken",
                  r.matched ? "text-ink-3" : "cursor-pointer hover:bg-sunken",
                  selected === r.id &&
                    "bg-brand-tint shadow-[inset_3px_0_0_var(--brand)]",
                )}
              >
                <span className="w-14 shrink-0 text-ink-4">
                  {formatDate(r.date, "short")}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {r.description}
                  {r.link ? (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 font-mono text-xs text-ink-4">
                      <LinkIcon className="size-3" aria-label="Matched to" />
                      {r.link}
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    r.amount > 0 && "text-success",
                  )}
                >
                  {formatSignedRWF(r.amount)}
                </span>
                {badge(r)}
                {action?.(r)}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          className="py-8"
          icon={<CheckCircle2Icon />}
          title={empty}
        />
      )}
    </Panel>
  );
}

function CreateEntryModal({
  line,
  db,
  onClose,
}: {
  line: BankStatementLine;
  db: ReturnType<typeof useFinanceRefs>;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<"income" | "expense">(
    line.amount > 0 ? "income" : "expense",
  );
  const guess = /interest/i.test(line.description)
    ? "4300"
    : /fee|charge|sms|cheque/i.test(line.description)
      ? "5900"
      : "";
  const [code, setCode] = useState(guess);
  const [dept, setDept] = useState<DepartmentId>("finance");
  const [rule, setRule] = useState(true);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!code) return notify.error("Pick a category.");
    setBusy(true);
    try {
      const r = await financeApi.createEntryFromLine(line.id, {
        ledgerCode: code,
        departmentId: dept,
      });
      toastUndo(
        `Created ${r.name} ${formatRWF(Math.abs(line.amount))} and matched.`,
        () => financeApi.undoFinance(r.token),
      );
      if (rule)
        notify.info(
          `Rule noted — '${line.description.toUpperCase()}' will be suggested as ${r.name}.`,
        );
      onClose();
    } catch (e) {
      notify.error("Couldn't create the entry.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Create entry from bank line"
      description={`${line.description} · ${formatDate(line.date, "medium")}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            Create & match
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <SegmentedControl
          aria-label="Entry type"
          value={kind}
          onChange={(k) => (setKind(k), setCode(""))}
          segments={[
            { value: "income", label: "Income" },
            { value: "expense", label: "Expense" },
          ]}
        />
        <FormField label="Category" htmlFor="ce-cat" required>
          <SimpleSelect
            id="ce-cat"
            value={code}
            onChange={setCode}
            options={categoryOptions(db, kind)}
            placeholder="Pick a category"
          />
        </FormField>
        <FormField label="Department" htmlFor="ce-dept">
          <SimpleSelect
            id="ce-dept"
            value={dept}
            onChange={setDept}
            options={DEPT_OPTIONS}
          />
        </FormField>
        <div className="flex justify-between rounded-lg bg-sunken px-3 py-2 text-sm">
          <span>Amount (from the bank)</span>
          <strong className="tabular-nums">
            {formatSignedRWF(line.amount)} RWF
          </strong>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={rule} onCheckedChange={(v) => setRule(!!v)} /> Next
          time, suggest this category for “{line.description}”
        </label>
      </div>
    </Modal>
  );
}
