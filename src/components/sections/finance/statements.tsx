"use client";

/**
 * Q3 statement viewers on the P&L pattern: trial balance and balance sheet (cash basis,
 * derived from the cash book by `selectors/statements.ts`).
 */

import {
  CalendarClockIcon,
  CircleCheckIcon,
  DownloadIcon,
  FileBarChartIcon,
  LandmarkIcon,
  ScaleIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { KpiCard } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import {
  GroupedMoneyTable,
  type MoneyLine,
} from "@/components/blocks/grouped-money-table";
import { EmptyState, ErrorState, NoAccess } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { financeApi, reportsApi, useQuery } from "@/data/api";
import type { ApiError } from "@/data/api/client";
import {
  lastPeriods,
  periodEnd,
  periodOf,
  addMonths,
  periodStart,
  today,
} from "@/data/clock";
import { monthLabel } from "@/data/selectors/finance-views";
import type { BsLine, TbRow } from "@/data/selectors/statements";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatDelta } from "@/lib/format";
import { parseAsPeriod, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { KPI_STRIP, SimpleSelect, usePhoneMoney } from "./parts";

const SPEC = { period: { ...parseAsPeriod, default: periodOf(today()) } };
/** Month end, capped at today for the running month. */
const asOfOf = (p: string) => (periodEnd(p) > today() ? today() : periodEnd(p));
const short = (p: string) => monthLabel(p).replace(/^(\w{3})\w*/, "$1");

function StatementHeader({
  slug,
  title,
  description,
  file,
}: {
  slug: string;
  title: string;
  description: string;
  file: string;
}) {
  return (
    <PageHeader
      back={{ href: "/reports", label: "Reports" }}
      title={title}
      description={description}
      actions={
        <>
          <Button variant="outline" asChild>
            <Link href={`/reports?schedule=${slug}`}>
              <CalendarClockIcon /> Schedule
            </Link>
          </Button>
          <Button
            onClick={() =>
              notify
                .promise(reportsApi.recordExport(slug, file, 640_000), {
                  loading: "Preparing export…",
                  success: `Exported ${file.replace(/\.pdf$/, "")}.`,
                  error: "Export failed — try again.",
                })
                .then(() => window.print())
            }
          >
            <DownloadIcon /> Export
          </Button>
        </>
      }
    />
  );
}

function PeriodPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (p: string) => void;
}) {
  return (
    <SimpleSelect
      aria-label="As at month end"
      value={value}
      onChange={onChange}
      options={lastPeriods(12)
        .reverse()
        .map((x) => ({ value: x, label: `As at ${short(x)}` }))}
      className="w-40"
    />
  );
}

function LoadState({
  error,
  retry,
  what,
}: {
  error: Error | undefined;
  retry: () => void;
  what: string;
}) {
  if (!error) return <LinesSkeleton rows={14} />;
  if ((error as ApiError).code === "forbidden")
    return <NoAccess module={what} description={errorText(error)} />;
  return (
    <ErrorState
      title={`Couldn't load the ${what.toLowerCase()}.`}
      description={errorText(error)}
      onRetry={retry}
    />
  );
}

const NotLocked = ({ period }: { period: string }) => (
  <Callout tone="info">
    {monthLabel(period)} isn&apos;t locked yet — numbers may still change.{" "}
    <Link className="underline" href={`/finance/close/${period}`}>
      Month-end close
    </Link>
  </Callout>
);

const BalancedChip = ({ ok, diff }: { ok: boolean; diff: number }) =>
  ok ? (
    <Chip tone="success">
      <CircleCheckIcon className="size-3" /> Balanced
    </Chip>
  ) : (
    <Chip tone="danger">Out by {diff.toLocaleString("en-US")} RWF</Chip>
  );

const TYPE_SECTION: Record<TbRow["type"], string> = {
  asset: "Assets",
  liability: "Liabilities",
  equity: "Equity",
  income: "Income",
  expense: "Expenses",
};

/* ───────────── Trial balance ───────────── */

export function TrialBalancePage() {
  const { money, full } = usePhoneMoney();
  const [q, setQ] = useQueryStates(SPEC);
  const asOf = asOfOf(q.period);
  const res = useQuery(() => financeApi.getTrialBalance(asOf), [asOf]);
  const tb = res.data;
  const lines: MoneyLine[] = [];
  if (tb) {
    for (const type of Object.keys(TYPE_SECTION) as TbRow["type"][]) {
      const rows = tb.rows.filter((r) => r.type === type);
      if (!rows.length) continue;
      lines.push({ kind: "section", label: TYPE_SECTION[type] });
      for (const r of rows)
        lines.push({
          kind: "line",
          id: r.code || "none",
          label: (
            <span>
              <span className="mr-2 font-mono text-xs text-ink-4">
                {r.code || "—"}
              </span>
              {r.name}
            </span>
          ),
          values: { debit: r.debit || null, credit: r.credit || null },
        });
    }
    lines.push({
      kind: "result",
      id: "total",
      label: "Total",
      values: { debit: tb.totals.debit, credit: tb.totals.credit },
    });
  }
  return (
    <div className="flex flex-col gap-5">
      <StatementHeader
        slug="trial-balance"
        title="Trial balance"
        description={`Ledger balances as at ${formatDate(asOf, "medium")} · cash basis`}
        file={`Trial balance ${short(q.period)}.pdf`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker value={q.period} onChange={(v) => setQ({ period: v })} />
        {tb ? (
          <BalancedChip
            ok={tb.balanced}
            diff={Math.abs(tb.totals.debit - tb.totals.credit)}
          />
        ) : null}
      </div>
      {!tb ? (
        <LoadState error={res.error} retry={res.retry} what="Trial balance" />
      ) : (
        <>
          {!tb.locked ? <NotLocked period={q.period} /> : null}
          <div className={`${KPI_STRIP} sm:grid-cols-3`}>
            <KpiCard
              label="Total debits"
              icon={<ScaleIcon />}
              value={money(tb.totals.debit)}
              valueTitle={full(tb.totals.debit)}
              unit="RWF"
            />
            <KpiCard
              label="Total credits"
              icon={<ScaleIcon />}
              value={money(tb.totals.credit)}
              valueTitle={full(tb.totals.credit)}
              unit="RWF"
            />
            <KpiCard
              label="Accounts with a balance"
              icon={<FileBarChartIcon />}
              value={String(tb.rows.length)}
              sub="Bank, ledger and equity"
            />
          </div>
          {tb.rows.length ? (
            <GroupedMoneyTable
              className="max-xl:text-[13px] max-xl:[&_td]:px-2 max-xl:[&_th]:px-2"
              columns={[
                { key: "debit", label: "Debit", emphasis: true },
                { key: "credit", label: "Credit", emphasis: true },
              ]}
              lines={lines}
            />
          ) : (
            <EmptyState
              icon={<FileBarChartIcon />}
              title={`Nothing posted by ${monthLabel(q.period)} yet.`}
            />
          )}
          <p className="text-xs text-ink-4">
            Each bank, MoMo and cash account is listed as an asset; opening
            balances sit in Opening balance equity. Income and expenses add up
            since the books started.
          </p>
        </>
      )}
    </div>
  );
}

/* ───────────── Balance sheet ───────────── */

export function BalanceSheetPage() {
  const { money, full } = usePhoneMoney();
  const [q, setQ] = useQueryStates(SPEC);
  const asOf = asOfOf(q.period);
  const cmpPeriod = periodOf(addMonths(periodStart(q.period), -1));
  const cmpAsOf = periodEnd(cmpPeriod);
  const res = useQuery(
    () => financeApi.getBalanceSheet(asOf, cmpAsOf),
    [asOf, cmpAsOf],
  );
  const d = res.data;
  const change = (a: number, b: number) =>
    b && a !== b ? (
      <span className={cn("text-xs", a >= b ? "text-success" : "text-danger")}>
        {formatDelta((a - b) / Math.abs(b), 1)}
      </span>
    ) : null;
  const section = (
    label: string,
    key: "assets" | "liabilities" | "equity",
  ): MoneyLine[] => {
    if (!d) return [];
    const prev = new Map(d.compare[key].map((l: BsLine) => [l.code, l.amount]));
    return [
      { kind: "section", label },
      ...d.current[key].map((l): MoneyLine => ({
        kind: "line",
        id: `${key}-${l.code || "none"}`,
        label: l.name,
        values: { now: l.amount, before: prev.get(l.code) ?? null },
        trailing: change(l.amount, prev.get(l.code) ?? 0),
      })),
      {
        kind: "subtotal",
        id: `${key}-total`,
        label: `Total ${label.toLowerCase()}`,
        values: { now: d.current.totals[key], before: d.compare.totals[key] },
        trailing: change(d.current.totals[key], d.compare.totals[key]),
      },
    ];
  };
  const lines: MoneyLine[] = d
    ? [
        ...section("Assets", "assets"),
        ...section("Liabilities", "liabilities"),
        ...section("Equity", "equity"),
        {
          kind: "result",
          id: "le",
          label: "Liabilities + equity",
          values: {
            now: d.current.totals.liabilities + d.current.totals.equity,
            before: d.compare.totals.liabilities + d.compare.totals.equity,
          },
        },
      ]
    : [];
  return (
    <div className="flex flex-col gap-5">
      <StatementHeader
        slug="balance-sheet"
        title="Balance sheet"
        description={`As at ${formatDate(asOf, "medium")} · compared with ${monthLabel(cmpPeriod)} · cash basis`}
        file={`Balance sheet ${short(q.period)}.pdf`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker value={q.period} onChange={(v) => setQ({ period: v })} />
        {d ? (
          <BalancedChip
            ok={d.current.balanced}
            diff={Math.abs(
              d.current.totals.assets -
                d.current.totals.liabilities -
                d.current.totals.equity,
            )}
          />
        ) : null}
      </div>
      {!d ? (
        <LoadState error={res.error} retry={res.retry} what="Balance sheet" />
      ) : (
        <>
          {!d.locked ? <NotLocked period={q.period} /> : null}
          <div className={`${KPI_STRIP} sm:grid-cols-3`}>
            <KpiCard
              label="Assets"
              icon={<WalletIcon />}
              value={money(d.current.totals.assets)}
              valueTitle={full(d.current.totals.assets)}
              unit="RWF"
            />
            <KpiCard
              label="Liabilities"
              icon={<LandmarkIcon />}
              value={money(d.current.totals.liabilities)}
              valueTitle={full(d.current.totals.liabilities)}
              unit="RWF"
            />
            <KpiCard
              label="Equity"
              icon={<ScaleIcon />}
              value={money(d.current.totals.equity)}
              valueTitle={full(d.current.totals.equity)}
              unit="RWF"
            />
          </div>
          <GroupedMoneyTable
            className="max-xl:text-[13px] max-xl:[&_td]:px-2 max-xl:[&_th]:px-2"
            columns={[
              { key: "now", label: short(q.period), emphasis: true },
              { key: "before", label: short(cmpPeriod) },
            ]}
            lines={lines}
            trailingLabel="Change"
          />
          <p className="text-xs text-ink-4">
            Cash basis: tax paid before it is booked as owed shows under assets as “… paid”; liabilities are what is held or withheld
            (deposits), not what is owed. Retained earnings are income minus
            expenses since the books started.
          </p>
        </>
      )}
    </div>
  );
}
