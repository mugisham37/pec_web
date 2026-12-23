"use client";

import { AccountPicker } from "@/components/sections/shared/account-picker";
import { createColumnHelper } from "@tanstack/react-table";
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  HandCoinsIcon,
  HourglassIcon,
  InfoIcon,
  PrinterIcon,
  PercentIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { KpiCard, KpiRow } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState,
} from "@/components/blocks/states";
import { ChartCard, StackedBarChart } from "@/components/charts";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { PeriodBar } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { RankedList } from "@/components/sections/shared/lists";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MonoRef } from "@/components/ui/money";
import { KeyValueRow, PersonCell } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { realEstateApi, useMutation, useQuery } from "@/data/api";
import { PrintLayout } from "@/components/shell/layouts";
import { periodOf, today } from "@/data/clock";
import { monthName, type CommissionRow } from "@/data/selectors";
import { errorText, notify } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatDelta,
  formatPercent,
  formatRWF,
} from "@/lib/format";
import {
  periodLabel,
  periodRange,
  shiftPeriod,
  type Grain,
  type PeriodValue,
} from "@/lib/period";
import { chartColor } from "@/lib/tones";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";

const TABS = ["all", "rent", "sale", "outstanding"] as const;
type Tab = (typeof TABS)[number];
const SPEC = {
  period: { ...parseAsString, default: periodOf(today()) },
  range: {
    ...parseAsEnum(["month", "quarter", "year"] as const),
    default: "month" as Exclude<Grain, "custom">,
  },
  tab: { ...parseAsEnum(TABS), default: "all" as Tab },
  months: { ...parseAsEnum(["6", "12"] as const), default: "6" as "6" | "12" },
  q: { ...parseAsString, default: "" },
  status: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  com: { ...parseAsString, default: "" },
};
const col = createColumnHelper<typeof dataTableFeatures, CommissionRow>();

/** Months of a period value that have happened (a year view stops at this month). */
function monthsOf(p: PeriodValue): string[] {
  const { from, to } = periodRange(p);
  const out: string[] = [];
  for (
    let m = from.slice(0, 7);
    m <= to.slice(0, 7) && m <= periodOf(today());
    m = shiftPeriod({ grain: "month", anchor: m }, 1).anchor
  )
    out.push(m);
  return out;
}
const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

/** S16 /real-estate/commissions: earned vs received, by month and by landlord, with the ledger. */
export function CommissionsPage() {
  const [q, setQ] = useQueryStates(SPEC);
  const pv: PeriodValue = { grain: q.range, anchor: q.period };
  const periods = monthsOf(pv);
  const key = periods.join(",");
  const data = useQuery(
    () => realEstateApi.getCommissions(periods, Number(q.months)),
    [key, q.months],
  );
  const canReceive = useCan("transactions", "create");
  const canAdjust = useCan("real-estate", "edit");
  const [receive, setReceive] = useState<CommissionRow>();
  const [adjust, setAdjust] = useState<CommissionRow>();

  const all = useMemo(() => data.data?.rows ?? [], [data.data]);
  const rows = all.filter(
    (r) =>
      (q.tab === "all" ||
        (q.tab === "outstanding"
          ? r.status === "outstanding"
          : r.source === q.tab)) &&
      (!q.status.length || q.status.includes(r.status)) &&
      (!q.q ||
        `${r.party} ${r.ref} ${r.sourceRef ?? ""}`
          .toLowerCase()
          .includes(q.q.toLowerCase())),
  );
  const sum = (
    list: CommissionRow[],
    f: (r: CommissionRow) => number = (r) => r.amount,
  ) => list.reduce((s, r) => s + f(r), 0);
  const earned = sum(all);
  const prevEarned = sum(data.data?.prevRows ?? []);
  const received = sum(all.filter((r) => r.status === "received"));
  const outstanding = all.filter((r) => r.status === "outstanding");
  const rent = all.filter((r) => r.source === "rent");
  const rentBasis = sum(rent, (r) => r.basis);
  const label = periodLabel(pv);

  const columns = col.columns([
    col.accessor("party", {
      header: "Landlord / source",
      cell: (c) => {
        const r = c.row.original;
        return r.source === "rent" ? (
          <PersonCell
            name={r.party}
            meta={`${r.byProperty?.length ?? 0} propert${r.byProperty?.length === 1 ? "y" : "ies"} · ${monthName(r.period)}`}
          />
        ) : (
          <span className="block min-w-40">
            <span className="font-medium">Property sale</span>
            <span className="block text-xs text-ink-4">{r.party}</span>
          </span>
        );
      },
    }),
    col.accessor("basis", {
      header: "Base",
      cell: (c) => (
        <span className="tabular-nums">
          {formatRWF(c.getValue())}
          <span className="block text-xs text-ink-4">
            {c.row.original.source === "rent" ? "Rent collected" : "Sale price"}
          </span>
        </span>
      ),
      meta: { numeric: true, hideBelow: "lg" },
    }),
    col.accessor("rateBps", {
      header: "Rate",
      cell: (c) => (
        <span
          className="tabular-nums"
          title="Per the landlord's management or listing agreement"
        >
          {pct(c.getValue())}
        </span>
      ),
      meta: { numeric: true, hideBelow: "md" },
    }),
    col.accessor("amount", {
      header: "Commission",
      cell: (c) => (
        <span className="font-semibold tabular-nums">
          {formatRWF(c.getValue())}
        </span>
      ),
      meta: { numeric: true, footer: formatRWF(sum(rows)) },
    }),
    col.accessor((r) => (r.status === "received" ? r.amount : 0), {
      id: "received",
      header: "Received",
      cell: (c) => (
        <span className="tabular-nums">{formatRWF(c.getValue())}</span>
      ),
      meta: {
        numeric: true,
        hideBelow: "md",
        footer: formatRWF(sum(rows.filter((r) => r.status === "received"))),
      },
    }),
    col.accessor("status", {
      header: "Status",
      cell: (c) =>
        c.getValue() === "received" ? (
          <Chip tone="success" className="[&_svg]:size-3">
            <CheckCircle2Icon /> Received
          </Chip>
        ) : (
          <Chip tone="warning" className="[&_svg]:size-3">
            <HourglassIcon /> Outstanding
          </Chip>
        ),
    }),
    col.display({
      id: "source",
      header: "Settled by",
      cell: (c) => {
        const r = c.row.original;
        return r.sourceHref ? (
          <Link
            href={r.sourceHref}
            onClick={(e) => e.stopPropagation()}
            className="text-sm text-brand-ink hover:underline"
          >
            {r.source === "rent"
              ? r.status === "received"
                ? `Payout ${r.sourceRef}`
                : "Kept at payout"
              : r.sourceRef}
          </Link>
        ) : null;
      },
      meta: { hideBelow: "xl" },
    }),
    col.display({
      id: "menu",
      header: () => <span className="sr-only">Actions</span>,
      cell: (c) => {
        const r = c.row.original;
        return r.source === "sale" &&
          r.status === "outstanding" &&
          canReceive ? (
          <span onClick={(e) => e.stopPropagation()}>
            <ActionMenu
              items={[
                {
                  label: "Mark received",
                  icon: <WalletIcon />,
                  onSelect: () => setReceive(r),
                },
              ]}
              label={`Actions for ${r.ref}`}
            />
          </span>
        ) : null;
      },
    }),
  ]);

  const series = data.data?.series ?? [];
  return (
    <ListPage
      title="Commissions"
      count={data.data ? all.length : undefined}
      description={
        data.data
          ? `${label} · ${new Set(rent.map((r) => r.party)).size} landlords · ${all.length - rent.length} property sale${all.length - rent.length === 1 ? "" : "s"}`
          : "What PEC earns on rent and sales"
      }
      actions={
        <>
          <PeriodBar
            value={pv}
            onChange={(v) =>
              setQ({
                period: v.anchor,
                range: v.grain === "custom" ? "month" : v.grain,
              })
            }
            grains={["month", "quarter", "year"]}
          />
          <Button asChild variant="ghost">
            <Link href="/real-estate/commissions/rules">Rates</Link>
          </Button>
          <Button asChild variant="outline">
            <Link
              href={`/print/commissions?period=${q.period}&range=${q.range}`}
            >
              <PrinterIcon /> Monthly report
            </Link>
          </Button>
          <ExportMenu
            title={`Commissions ${label}`}
            module="real-estate"
            noun="commissions"
            rows={rows}
            columns={[
              { header: "Ref", value: (r) => r.ref },
              { header: "Month", value: (r) => r.period },
              { header: "Source", value: (r) => r.source },
              { header: "Landlord / sale", value: (r) => r.party },
              { header: "Base", value: (r) => r.basis },
              { header: "Rate %", value: (r) => r.rateBps / 100 },
              { header: "Commission", value: (r) => r.amount },
              { header: "Status", value: (r) => r.status },
            ]}
          />
        </>
      }
      kpis={
        <div className="flex flex-col gap-4">
          {data.data ? (
            <KpiRow>
              <KpiCard
                label="Commission earned"
                icon={<HandCoinsIcon />}
                value={formatCompactRWF(earned)}
                unit="RWF"
                valueTitle={formatRWF(earned, true)}
                delta={
                  prevEarned ? (
                    <Chip tone={earned >= prevEarned ? "success" : "danger"}>
                      {formatDelta((earned - prevEarned) / prevEarned)}
                    </Chip>
                  ) : undefined
                }
                sub="vs previous period"
                trend={series.map((s) => s.rent + s.sale)}
              />
              <KpiCard
                label="Received"
                icon={<CheckCircle2Icon />}
                value={formatCompactRWF(received)}
                unit="RWF"
                sub={`Kept from payouts ${formatCompactRWF(sum(all.filter((r) => r.status === "received" && r.source === "rent")))} · paid in ${formatCompactRWF(sum(all.filter((r) => r.status === "received" && r.source === "sale")))}`}
                footer={
                  <span className="text-xs text-ink-4">
                    {earned ? formatPercent(received / earned) : "0%"} of earned
                  </span>
                }
              />
              <KpiCard
                label="Outstanding"
                icon={<CircleAlertIcon />}
                tone={outstanding.length ? "warning" : undefined}
                value={formatCompactRWF(sum(outstanding))}
                unit="RWF"
                sub={`${outstanding.length} item${outstanding.length === 1 ? "" : "s"} · rent is kept at the next payout`}
                href={`/real-estate/commissions?period=${q.period}&range=${q.range}&tab=outstanding`}
              />
              <KpiCard
                label="Effective rate"
                icon={<PercentIcon />}
                value={
                  rentBasis ? formatPercent(sum(rent) / rentBasis, 1) : "–"
                }
                sub={`of ${formatCompactRWF(rentBasis)} RWF rent collected`}
              />
            </KpiRow>
          ) : (
            <KpiRow>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[112px] rounded-card" />
              ))}
            </KpiRow>
          )}

          <div className="grid gap-4 xl:grid-cols-12">
            <ChartCard
              className="xl:col-span-8"
              title="Commission by month"
              summary={
                series.length
                  ? `${monthName(series.at(-1)!.period)}: ${formatRWF(series.at(-1)!.rent + series.at(-1)!.sale, true)}`
                  : undefined
              }
              action={
                <SegmentedControl
                  aria-label="Months shown"
                  size="sm"
                  value={q.months}
                  onChange={(months) => setQ({ months })}
                  segments={[
                    { value: "6", label: "6 months" },
                    { value: "12", label: "12 months" },
                  ]}
                />
              }
            >
              {data.error && !data.data ? (
                <ErrorState title="Chart couldn't load" onRetry={data.retry} />
              ) : data.data ? (
                <StackedBarChart
                  data={series.map((s) => ({
                    month: monthName(s.period).slice(0, 3),
                    rent: s.rent,
                    sale: s.sale,
                  }))}
                  xKey="month"
                  height={300}
                  series={[
                    {
                      key: "rent",
                      label: "Rent commission",
                      color: chartColor.brand,
                    },
                    {
                      key: "sale",
                      label: "Sales commission",
                      color: chartColor.navy,
                    },
                  ]}
                  onSelect={(i) =>
                    series[i] &&
                    setQ({ period: series[i].period, range: "month" })
                  }
                />
              ) : (
                <Skeleton className="h-60" />
              )}
            </ChartCard>
            <RankedList
              className="xl:col-span-4"
              title="Top landlords by commission"
              loading={!data.data}
              items={Object.values(
                all.reduce<
                  Record<
                    string,
                    {
                      id: string;
                      label: string;
                      value: number;
                      href?: string;
                      n: number;
                    }
                  >
                >((m, r) => {
                  if (r.source !== "rent") return m;
                  const k = r.party;
                  m[k] ??= {
                    id: k,
                    label: k,
                    value: 0,
                    href:
                      r.landlordSlug &&
                      `/real-estate/landlords/${r.landlordSlug}?period=${r.period}`,
                    n: 0,
                  };
                  m[k].value += r.amount;
                  m[k].n = Math.max(m[k].n, r.byProperty?.length ?? 0);
                  return m;
                }, {}),
              ).map((x) => ({
                id: x.id,
                label: x.label,
                value: x.value,
                href: x.href,
                meta: `${x.n} propert${x.n === 1 ? "y" : "ies"} · ${earned ? formatPercent(x.value / earned) : "0%"} of total`,
              }))}
              viewAllHref="/real-estate/landlords"
            />
          </div>
        </div>
      }
      error={data.error && !data.data ? data.error : undefined}
      onRetry={data.retry}
      toolbar={
        <ListToolbar
          chips={{
            value: q.tab,
            onChange: (tab) => setQ({ tab }),
            options: [
              { value: "all", label: "All", count: all.length },
              { value: "rent", label: "Rent", count: rent.length },
              {
                value: "sale",
                label: "Sales",
                count: all.length - rent.length,
              },
              {
                value: "outstanding",
                label: "Outstanding",
                count: outstanding.length,
                tone: outstanding.length ? "warning" : undefined,
              },
            ],
          }}
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Landlord, property or ref",
          }}
          filters={[
            {
              key: "status",
              label: "Status",
              value: q.status,
              onChange: (status) => setQ({ status }),
              options: [
                { value: "received", label: "Received" },
                { value: "outstanding", label: "Outstanding" },
              ],
            },
          ]}
          resultCount={data.data ? rows.length : undefined}
          noun="commissions"
        />
      }
    >
      <p className="flex items-start gap-2 rounded-control border border-info/30 bg-info-soft px-3 py-2 text-sm text-ink-2">
        <InfoIcon className="mt-0.5 size-4 shrink-0 text-info" />
        Rent commission is calculated from rent collected, using each
        landlord&apos;s agreement, and kept when the payout is made. Sale fees
        are paid in by the seller on completion.
      </p>
      <DataTable
        views="commissions"
        exportName="Commissions"
        data={rows}
        columns={columns}
        getRowId={(r) => r.id}
        activeRowId={all.find((r) => r.ref === q.com)?.id}
        onRowClick={(r) => setQ({ com: r.ref })}
        loading={data.loading && !data.data}
        pageSize={25}
        showFooter
        caption={`Commission ledger ${label}`}
        renderExpanded={(r) =>
          r.byProperty?.length ? (
            <ul className="divide-y divide-divider text-sm">
              {r.byProperty.map((p) => (
                <li
                  key={p.name}
                  className="grid grid-cols-[1fr_auto_auto] gap-6 py-1.5"
                >
                  <span>
                    {p.name} · {p.payments} payments
                  </span>
                  <span className="text-ink-3 tabular-nums">
                    {formatRWF(p.basis)}
                  </span>
                  <span className="w-28 text-right tabular-nums">
                    {formatRWF(p.amount)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-3">
              Sale fee {pct(r.rateBps)} of {formatRWF(r.basis, true)}
              {r.receivedOn
                ? ` · received ${r.receivedOn}`
                : " · due on completion"}
              .
            </p>
          )
        }
        empty={
          all.length ? (
            <NoResultsState
              icon={<HandCoinsIcon />}
              title="No commissions match."
              onClear={() => setQ({ tab: null, q: null, status: null })}
            />
          ) : (
            <EmptyState
              icon={<HandCoinsIcon />}
              title={`No commission for ${label}.`}
              description="Commission appears when rent is collected or a sale completes."
              action={
                <Button asChild variant="outline">
                  <Link href="/real-estate/rent">View rent</Link>
                </Button>
              }
            />
          )
        }
        mobileCard={(r) => (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate font-medium">
                {r.source === "rent" ? r.party : `Sale · ${r.party}`}
              </div>
              <div className="text-xs text-ink-4">
                <MonoRef value={r.ref} /> · {monthName(r.period)}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="font-semibold tabular-nums">
                {formatRWF(r.amount)}
              </span>
              <Chip tone={r.status === "received" ? "success" : "warning"}>
                {r.status === "received" ? "Received" : "Outstanding"}
              </Chip>
            </div>
          </div>
        )}
      />
      {q.com && data.data ? (
        <CommissionPanel
          row={all.find((r) => r.ref === q.com)}
          canReceive={canReceive}
          onReceive={setReceive}
          onAdjust={canAdjust ? setAdjust : undefined}
          onClose={() => setQ({ com: null })}
        />
      ) : null}
      {adjust ? (
        <AdjustCommissionModal row={adjust} onClose={() => setAdjust(undefined)} />
      ) : null}
      {receive ? (
        <MarkReceivedModal
          row={receive}
          onClose={() => setReceive(undefined)}
        />
      ) : null}
    </ListPage>
  );
}

/** S18 Adjust: new amount + reason → approval (finance manager); the amount changes only when approved. */
function AdjustCommissionModal({
  row,
  onClose,
}: {
  row: CommissionRow;
  onClose: () => void;
}) {
  const [value, setValue] = useState(String(row.amount));
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [apiErr, setApiErr] = useState<string>();
  const run = useMutation(realEstateApi.requestCommissionAdjustment);
  const amount = Number(value.replace(/[^\d]/g, ""));
  const errors = {
    amount: !value.trim()
      ? "Enter the corrected amount."
      : amount === row.amount
        ? "The new amount is the same as the current one."
        : undefined,
    reason: reason.trim().length < 5 ? "Say why (at least 5 characters)." : undefined,
  };
  const submit = async () => {
    setTouched(true);
    if (errors.amount || errors.reason) return;
    try {
      const res = await run.run(row.commissionId!, amount, reason);
      notify.success(
        `Adjustment sent for approval`,
        `${res.approverRole === "ceo" ? "The CEO" : "The finance manager"} decides. ${row.ref} keeps ${formatRWF(row.amount, true)} until then.`,
      );
      onClose();
    } catch (e) {
      setApiErr(errorText(e));
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Adjust ${row.ref}`}
      description={`${row.party} · now ${formatRWF(row.amount, true)} (${pct(row.rateBps)} of ${formatRWF(row.basis, true)})`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={run.pending}>
            Send for approval
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Corrected amount (RWF)"
          htmlFor="adj-amt"
          required
          error={touched ? errors.amount : undefined}
        >
          <Input
            id="adj-amt"
            inputMode="numeric"
            value={value}
            onChange={(e) => (setValue(e.target.value), setApiErr(undefined))}
          />
        </FormField>
        <FormField
          label="Reason"
          htmlFor="adj-why"
          required
          error={touched ? errors.reason : apiErr}
        >
          <Textarea
            id="adj-why"
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => (setReason(e.target.value), setApiErr(undefined))}
            placeholder="e.g. Discount agreed with the seller on 12 Dec"
          />
        </FormField>
      </div>
    </Modal>
  );
}

function MarkReceivedModal({
  row,
  onClose,
}: {
  row: CommissionRow;
  onClose: () => void;
}) {
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState<"bank" | "momo">("bank");
  const [accountId, setAccountId] = useState<string>();
  const [reference, setReference] = useState("");
  const [err, setErr] = useState<string>();
  const run = useMutation(realEstateApi.markCommissionReceived);
  const submit = async () => {
    if (!reference.trim()) return setErr("Enter the bank or MoMo reference.");
    try {
      await run.run(row.commissionId!, { date, method, reference, accountId });
      notify.success(
        `Commission marked received · ${formatRWF(row.amount, true)}`,
        row.party,
      );
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Mark commission received"
      description={`${row.party} · ${formatRWF(row.amount, true)}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={run.pending}>
            {run.pending ? "Saving…" : "Mark received"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Received on" htmlFor="rc-date">
          <IsoDatePicker id="rc-date" value={date} onChange={setDate} />
        </FormField>
        <FormField label="Into">
          <SegmentedControl
            aria-label="Received into"
            value={method}
            onChange={(m) => {
              setMethod(m);
              setAccountId(undefined);
            }}
            segments={[
              { value: "bank", label: "BK Main" },
              { value: "momo", label: "MTN MoMo" },
            ]}
          />
        </FormField>
        <AccountPicker method={method} value={accountId} onChange={setAccountId} />
        <FormField label="Reference" htmlFor="rc-ref" required error={err}>
          <Input
            id="rc-ref"
            value={reference}
            onChange={(e) => (setReference(e.target.value), setErr(undefined))}
            placeholder="e.g. FT26355ABC"
          />
        </FormField>
      </div>
    </Modal>
  );
}

const statusChip = (r: CommissionRow) =>
  r.status === "received" ? (
    <Chip tone="success" className="[&_svg]:size-3">
      <CheckCircle2Icon /> Received
    </Chip>
  ) : (
    <Chip tone="warning" className="[&_svg]:size-3">
      <HourglassIcon /> Outstanding
    </Chip>
  );

/** S16 row detail (SidePanel 560, `?com=`): calculation, agreement, where it came from, history. */
function CommissionPanel({
  row: r,
  canReceive,
  onReceive,
  onAdjust,
  onClose,
}: {
  row?: CommissionRow;
  canReceive: boolean;
  onReceive: (r: CommissionRow) => void;
  onAdjust?: (r: CommissionRow) => void;
  onClose: () => void;
}) {
  const rent = r?.source === "rent";
  const pending = r?.pendingAdjustment;
  return (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={r ? (rent ? r.party : `Sale fee · ${r.party}`) : "Commission"}
      description={r ? `${r.ref} · ${monthName(r.period)}` : undefined}
      footer={
        r ? (
          <>
            {r.sourceHref ? (
              <Button asChild variant="outline">
                <Link href={r.sourceHref}>
                  {rent ? "Open landlord statement" : "Open sale"}
                </Link>
              </Button>
            ) : null}
            {onAdjust && r.commissionId && r.status === "outstanding" && !pending ? (
              <Button variant="outline" onClick={() => onAdjust(r)}>
                Adjust
              </Button>
            ) : null}
            {!rent && r.status === "outstanding" && canReceive ? (
              <Button onClick={() => onReceive(r)}>
                <WalletIcon /> Mark received
              </Button>
            ) : null}
          </>
        ) : undefined
      }
    >
      {!r ? (
        <EmptyState
          icon={<HandCoinsIcon />}
          title="This commission isn't in the selected period."
          description="Change the period to the commission's month."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {pending ? (
            <p className="rounded-card border border-warning/30 bg-warning-tint px-4 py-3 text-sm">
              Adjustment to {formatRWF(pending.amount, true)} is waiting for approval: {pending.reason}
            </p>
          ) : null}
          <section>
            <h3 className="mb-2 text-sm font-semibold">Calculation</h3>
            <div className="rounded-card border border-line p-4">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-ink-3">
                  {rent ? "Rent collected" : "Sale price"}
                </span>
                <span className="tabular-nums">{formatRWF(r.basis, true)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-ink-3">× Rate</span>
                <span className="tabular-nums">{pct(r.rateBps)}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-divider pt-2">
                <span className="font-medium">Commission</span>
                <span className="text-lg font-semibold tabular-nums">
                  {formatRWF(r.amount, true)}
                </span>
              </div>
            </div>
            <p className="mt-2 text-xs text-ink-4">
              {rent
                ? `Per ${r.party}'s management agreement: ${pct(r.rateBps)} of rent collected, kept from the monthly payout.`
                : `Per the listing agreement: ${pct(r.rateBps)} of the sale price, paid in by the seller on completion.`}
            </p>
          </section>
          {r.byProperty?.length ? (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Source payments</h3>
              <ul className="divide-y divide-divider text-sm">
                {r.byProperty.map((p) => (
                  <li
                    key={p.name}
                    className="flex items-baseline justify-between gap-3 py-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{p.name}</span>
                      <span className="text-xs text-ink-4">
                        {p.payments} payments · {formatRWF(p.basis)} collected
                      </span>
                    </span>
                    <span className="tabular-nums">{formatRWF(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section>
            <h3 className="mb-1 text-sm font-semibold">Status</h3>
            <dl className="divide-y divide-divider">
              <KeyValueRow label="Status">{statusChip(r)}</KeyValueRow>
              <KeyValueRow label="Settled by">
                {rent ? "Kept at landlord payout" : "Paid in by seller"}
              </KeyValueRow>
              <KeyValueRow label="Received">
                {r.receivedOn
                  ? `${r.receivedOn}${r.sourceRef ? ` · ${r.sourceRef}` : ""}`
                  : rent
                    ? "At the next payout"
                    : "Due on completion"}
              </KeyValueRow>
            </dl>
          </section>
        </div>
      )}
    </SidePanel>
  );
}

/** S16 monthly report (`/print/commissions?period=&range=`): printable ledger with totals. */
export function CommissionReport() {
  const [q] = useQueryStates(SPEC);
  const company = useQuery(() => realEstateApi.getLetterhead(), []).data;
  const pv: PeriodValue = { grain: q.range, anchor: q.period };
  const periods = monthsOf(pv);
  const data = useQuery(
    () => realEstateApi.getCommissions(periods),
    [periods.join(",")],
  );
  if (data.error && !data.data)
    return (
      <ErrorState
        title="Couldn't load the report"
        description={errorText(data.error)}
        onRetry={data.retry}
      />
    );
  if (!data.data || !company) return <Skeleton className="m-8 h-96" />;
  const rows = data.data.rows;
  const total = (f: (r: CommissionRow) => boolean) =>
    rows.filter(f).reduce((s, r) => s + r.amount, 0);
  const groups = [
    { title: "Rent commission", list: rows.filter((r) => r.source === "rent") },
    { title: "Sale fees", list: rows.filter((r) => r.source === "sale") },
  ];
  return (
    <PrintLayout
      toolbar={
        <>
          <Button asChild variant="ghost">
            <Link
              href={`/real-estate/commissions?period=${q.period}&range=${q.range}`}
            >
              Back to commissions
            </Link>
          </Button>
          <Button onClick={() => window.print()}>
            <PrinterIcon /> Print
          </Button>
        </>
      }
    >
      <article className="mx-auto max-w-3xl rounded-card bg-surface p-6 shadow-card print:shadow-none md:p-10">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <h1 className="text-2xl font-semibold">Commission report</h1>
            <p className="text-sm text-ink-3">{periodLabel(pv)}</p>
          </div>
          <div className="text-right text-xs text-ink-3">
            <div className="font-medium text-ink">{company.name}</div>
            TIN {company.tin}
          </div>
        </header>
        <dl className="mb-6 grid grid-cols-3 gap-4 text-sm">
          {[
            ["Earned", total(() => true)],
            ["Received", total((r) => r.status === "received")],
            ["Outstanding", total((r) => r.status === "outstanding")],
          ].map(([k, v]) => (
            <div key={k} className="rounded-control border border-line p-3">
              <dt className="text-ink-4">{k}</dt>
              <dd className="font-semibold tabular-nums">
                {formatRWF(v as number, true)}
              </dd>
            </div>
          ))}
        </dl>
        {groups.map((g) => (
          <section key={g.title} className="mb-6">
            <h2 className="mb-2 font-semibold">{g.title}</h2>
            {g.list.length ? (
              <table className="w-full table-fixed text-sm">
                <thead className="text-left text-xs text-ink-4">
                  <tr className="border-b border-line">
                    <th className="py-1.5 font-medium">Landlord / sale</th>
                    <th className="w-32 py-1.5 text-right font-medium max-sm:hidden">
                      Base
                    </th>
                    <th className="w-16 py-1.5 text-right font-medium">Rate</th>
                    <th className="w-32 py-1.5 text-right font-medium">
                      Commission
                    </th>
                    <th className="w-28 py-1.5 pl-3 font-medium max-sm:hidden">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {g.list.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1.5">
                        {r.party}
                        <span className="block text-xs text-ink-4">
                          {r.ref} · {monthName(r.period)}
                        </span>
                      </td>
                      <td className="py-1.5 text-right tabular-nums max-sm:hidden">
                        {formatRWF(r.basis)}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {pct(r.rateBps)}
                      </td>
                      <td className="py-1.5 text-right font-medium tabular-nums">
                        {formatRWF(r.amount)}
                      </td>
                      <td className="py-1.5 pl-3 max-sm:hidden">
                        {r.status === "received" ? "Received" : "Outstanding"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-line font-semibold">
                    <td className="py-1.5 sm:hidden" colSpan={2}>
                      Total
                    </td>
                    <td className="py-1.5 max-sm:hidden" colSpan={3}>
                      Total
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatRWF(g.list.reduce((s, r) => s + r.amount, 0))}
                    </td>
                    <td className="max-sm:hidden" />
                  </tr>
                </tfoot>
              </table>
            ) : (
              <p className="text-sm text-ink-3">None in this period.</p>
            )}
          </section>
        ))}
        <p className="text-xs text-ink-4">
          Amounts in RWF. Rent commission is kept from landlord payouts; sale
          fees are paid in by the seller.
        </p>
      </article>
    </PrintLayout>
  );
}
