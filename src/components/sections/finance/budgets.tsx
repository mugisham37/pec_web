"use client";

import {
  AlertTriangleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CoinsIcon,
  DatabaseIcon,
  HandshakeIcon,
  PlusIcon,
  TrendingUpIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { KpiCard } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { Modal } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { Callout } from "@/components/ui/feedback";
import { eventsApi, financeApi, useQuery } from "@/data/api";
import { daysBetween, kigaliDate, today } from "@/data/clock";
import type { BudgetChange } from "@/data/api/finance";
import type { budgetOverview } from "@/data/selectors/finance-views";
import type { DepartmentId } from "@/domain/common";
import { errorText, notify } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatPercent,
  formatRWF,
  formatSignedRWF,
} from "@/lib/format";
import { departments } from "@/lib/tones";
import { parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { BudgetStatusChip, DEPT_OPTIONS, SimpleSelect } from "./parts";

type Overview = ReturnType<typeof budgetOverview>;
type Row = Overview["rows"][number];
const SPEC = {
  expand: { ...parseAsString, default: "" },
  change: { ...parseAsString, default: "" },
};

/** S44: budget vs spent + committed per department for one fiscal year; expand a department for its lines. */
export function BudgetsPage({ fiscalYear }: { fiscalYear: string }) {
  const fy = Number(fiscalYear);
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const res = useQuery(() => financeApi.getBudgetOverview(fy), [fy]);
  const canEdit = useCan("budgets", "edit");
  const o = res.data;
  const over = o?.rows.filter((r) => r.status === "over") ?? [];
  const warn = o?.rows
    .filter((r) => r.status === "warning")
    .sort((a, b) => b.used - a.used)[0];
  const spentPct = o && o.total.budget ? o.total.spent / o.total.budget : 0;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Budgets"
        description={`Fiscal year ${fy}${o ? ` · ${formatPercent(o.elapsed)} of the year gone` : ""} · alerts at 80% and 100%`}
        actions={
          <>
            <SimpleSelect
              aria-label="Fiscal year"
              value={String(fy)}
              onChange={(v) => router.push(`/finance/budgets/${v}`)}
              options={(o?.years.length ? o.years : [fy]).map((y) => ({
                value: String(y),
                label: `FY ${y}`,
              }))}
              className="w-28"
            />
            <Button onClick={() => setQ({ change: q.expand || "open" })}>
              <PlusIcon /> {canEdit ? "Budget change" : "Request change"}
            </Button>
          </>
        }
      />
      {res.error && !o ? (
        <ErrorState
          title="Couldn't load budgets."
          description={errorText(res.error)}
          onRetry={res.retry}
        />
      ) : !o ? (
        <LinesSkeleton rows={8} />
      ) : !o.rows.length ? (
        <EmptyState
          icon={<CoinsIcon />}
          title={`No budget for FY ${fy} yet.`}
          description="Budgets are set per department at the start of the year."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
            <KpiCard
              label="Total budget"
              icon={<DatabaseIcon />}
              value={formatRWF(o.total.budget)}
              unit="RWF"
            />
            <KpiCard
              label="Spent"
              icon={<TrendingUpIcon />}
              value={formatRWF(o.total.spent)}
              unit="RWF"
              delta={<Chip tone="brand">{formatPercent(spentPct)}</Chip>}
              footer={
                <div className="flex flex-col gap-1">
                  <ProgressBar
                    value={spentPct}
                    pace={o.elapsed}
                    label={`${formatPercent(spentPct)} of budget spent`}
                  />
                  <span className="text-center text-xs text-ink-4">
                    {formatPercent(o.elapsed)} year so far
                  </span>
                </div>
              }
            />
            <KpiCard
              label="Committed"
              icon={<HandshakeIcon />}
              value={formatRWF(o.total.committed)}
              unit="RWF"
              sub="Approved, not yet paid"
            />
            <KpiCard
              label="Over budget"
              icon={<AlertTriangleIcon />}
              tone={over.length ? "danger" : undefined}
              value={
                over.length
                  ? `${over.length} department${over.length === 1 ? "" : "s"}`
                  : "None"
              }
              footer={over.map((r) => (
                <Chip key={r.departmentId} tone="danger">
                  {departments[r.departmentId].label} +
                  {formatPercent(r.used - 1)}
                </Chip>
              ))}
            />
          </div>
          {warn ? (
            <p
              role="status"
              className="self-end rounded-full border border-info/30 bg-info-soft px-3 py-1.5 text-sm"
            >
              {departments[warn.departmentId].label} reached{" "}
              {formatPercent(warn.used)} — the manager and finance were
              notified.
            </p>
          ) : null}
          <div className="overflow-hidden rounded-card border border-line bg-surface shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="bg-sunken text-left text-[12px] font-medium text-ink-4">
                  <tr className="[&>th]:h-11 [&>th]:px-4 [&>th]:font-medium">
                    <th>Department</th>
                    <th className="text-right max-md:hidden">Budget</th>
                    <th className="text-right max-md:hidden">Spent</th>
                    <th className="text-right max-lg:hidden">Committed</th>
                    <th className="text-right">Remaining</th>
                    <th className="w-[22%] max-sm:hidden">Used</th>
                    <th className="max-sm:hidden">Status</th>
                    <th className="w-10">
                      <span className="sr-only">Expand</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {o.rows.map((r) => {
                    const open = q.expand === r.departmentId;
                    return (
                      <Fragment key={r.departmentId}>
                        <tr
                          className={cn(
                            "cursor-pointer border-t border-divider hover:bg-sunken [&>td]:h-12 [&>td]:px-4",
                            open && "bg-sunken",
                          )}
                          onClick={() =>
                            setQ({ expand: open ? "" : r.departmentId })
                          }
                        >
                          <td>
                            <span className="flex items-center gap-2.5 font-medium">
                              <span
                                className="size-2.5 shrink-0 rounded-full"
                                style={{
                                  background: departments[r.departmentId].color,
                                }}
                                aria-hidden
                              />
                              {departments[r.departmentId].label}
                            </span>
                          </td>
                          <td className="text-right max-md:hidden">
                            {formatRWF(r.budget)}
                          </td>
                          <td className="text-right max-md:hidden">
                            {formatRWF(r.spent)}
                          </td>
                          <td className="text-right max-lg:hidden">
                            {formatRWF(r.committed)}
                          </td>
                          <td
                            className={cn(
                              "text-right",
                              r.remaining < 0 && "font-medium text-danger",
                            )}
                          >
                            {formatSignedRWF(r.remaining).replace("+", "")}
                          </td>
                          <td className="max-sm:hidden">
                            <span className="flex items-center gap-3">
                              <ProgressBar
                                value={r.used}
                                autoTone
                                pace={o.elapsed}
                                className="flex-1"
                                label={`${formatPercent(r.used)} used`}
                              />
                              <span className="w-12 text-right font-medium">
                                {formatPercent(r.used)}
                              </span>
                            </span>
                          </td>
                          <td className="max-sm:hidden">
                            <BudgetStatusChip
                              status={r.status}
                              used={r.used}
                              remaining={r.remaining}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-label={`${open ? "Collapse" : "Expand"} ${departments[r.departmentId].label}`}
                              className="grid size-8 place-items-center rounded-control text-ink-3 hover:bg-subtle"
                            >
                              {open ? (
                                <ChevronDownIcon className="size-4" />
                              ) : (
                                <ChevronRightIcon className="size-4" />
                              )}
                            </button>
                          </td>
                        </tr>
                        {open ? (
                          <tr>
                            <td colSpan={8} className="bg-sunken/50 p-3 md:p-4">
                              <div
                                className={cn(
                                  r.departmentId === "events" &&
                                    "grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]",
                                )}
                              >
                                <DeptLines
                                  row={r}
                                  onChange={() =>
                                    setQ({ change: r.departmentId })
                                  }
                                />
                                {r.departmentId === "events" ? (
                                  <EventMoneyCard />
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-line font-semibold [&>td]:h-12 [&>td]:px-4">
                    <td>Total</td>
                    <td className="text-right max-md:hidden">
                      {formatRWF(o.total.budget)}
                    </td>
                    <td className="text-right max-md:hidden">
                      {formatRWF(o.total.spent)}
                    </td>
                    <td className="text-right max-lg:hidden">
                      {formatRWF(o.total.committed)}
                    </td>
                    <td className="text-right">
                      {formatRWF(o.total.remaining)}
                    </td>
                    <td colSpan={3} className="max-sm:hidden" />
                    <td className="sm:hidden" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
      {q.change && o ? (
        <BudgetChangeModal
          overview={o}
          initialDept={
            (o.rows.find((r) => r.departmentId === q.change)?.departmentId ??
              o.rows[0]?.departmentId) as DepartmentId
          }
          direct={canEdit}
          onClose={() => setQ({ change: "" })}
        />
      ) : null}
    </div>
  );
}

/** S44 "Event money": next event's ticket sales so far vs costs (spent + committed), and the break-even gap. */
function EventMoneyCard() {
  const day = today();
  const next = useQuery(async () => {
    try {
      const rows = (await eventsApi.listEvents()).map((r) => r.event);
      const live = rows.filter((e) => e.status !== "cancelled");
      // listEvents is sorted by start: the next one, else the last one.
      const pick = live.find((e) => kigaliDate(e.startsAt) >= day) ?? live.at(-1);
      return pick ? await eventsApi.getEvent(pick.slug) : null;
    } catch {
      return null; // no access to events: no card
    }
  }, [day]);
  if (!next.data) return null;
  const { event: ev, money: m } = next.data;
  const sales = m.totalIncome;
  const costs = m.spent + m.costs.reduce((a, c) => a + c.pending, 0);
  const gap = costs - sales;
  const days = daysBetween(day, kigaliDate(ev.startsAt));
  const top = Math.max(sales, costs, 1);
  const bars = [
    ["Sales", sales, "bg-info"],
    ["Costs", costs, "bg-brand"],
  ] as const;
  return (
    <section
      aria-label="Event money"
      className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
    >
      <div>
        <h3 className="font-semibold">Event money</h3>
        <p className="text-xs text-ink-3">{ev.name}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-ink-3">Ticket sales so far</dt>
          <dd className="font-semibold tabular-nums">{formatRWF(sales, true)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-3">Costs (spent + committed)</dt>
          <dd className="font-semibold tabular-nums">{formatRWF(costs, true)}</dd>
        </div>
      </dl>
      <div className="flex h-28 items-end justify-around gap-6 border-b border-line px-4" aria-hidden>
        {bars.map(([k, v, c]) => (
          <div key={k} className="flex w-20 flex-col items-center gap-1">
            <span className="text-xs font-medium tabular-nums">{formatCompactRWF(v)}</span>
            <span className={cn("w-full rounded-t", c)} style={{ height: `${Math.max(4, (v / top) * 80)}px` }} />
          </div>
        ))}
      </div>
      <div className="flex justify-around text-xs text-ink-3" aria-hidden>
        <span className="w-20 text-center">Sales</span>
        <span className="w-20 text-center">Costs</span>
      </div>
      <Callout tone={gap > 0 ? "warning" : "success"}>
        {gap > 0
          ? `Needs ${formatRWF(gap)} more sales to break even`
          : `Ahead of costs by ${formatRWF(-gap)}`}
        {days >= 0 ? ` · ${days} day${days === 1 ? "" : "s"} to event` : ""}
      </Callout>
      <Button variant="outline" asChild>
        <Link href={`/events/${ev.slug}`}>Open event</Link>
      </Button>
    </section>
  );
}

function DeptLines({ row, onChange }: { row: Row; onChange: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 sm:hidden">
        <BudgetStatusChip
          status={row.status}
          used={row.used}
          remaining={row.remaining}
        />
        <span className="text-ink-3">
          {formatPercent(row.used)} of {formatRWF(row.budget)} used
        </span>
      </div>
      <div className="overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full text-[13px] tabular-nums">
          <thead className="text-left text-[12px] text-ink-4">
            <tr className="[&>th]:h-9 [&>th]:px-3 [&>th]:font-medium">
              <th>Line</th>
              <th className="text-right">Budget</th>
              <th className="text-right max-md:hidden">Spent</th>
              <th className="text-right max-md:hidden">Committed</th>
              <th className="text-right">Left</th>
              <th className="w-[24%] max-sm:hidden">Progress</th>
            </tr>
          </thead>
          <tbody>
            {row.lines.map((l) => (
              <tr
                key={l.ledgerCode}
                className="border-t border-divider [&>td]:h-10 [&>td]:px-3"
              >
                <td>{l.name}</td>
                <td className="text-right">{formatRWF(l.budget)}</td>
                <td className="text-right max-md:hidden">
                  {formatRWF(l.spent)}
                </td>
                <td className="text-right max-md:hidden">
                  {formatRWF(l.committed)}
                </td>
                <td className={cn("text-right", l.left < 0 && "text-danger")}>
                  {formatRWF(l.left)}
                </td>
                <td className="max-sm:hidden">
                  <span className="flex items-center gap-2">
                    <ProgressBar
                      value={l.used}
                      autoTone
                      className="flex-1"
                      label={`${formatPercent(l.used)} used`}
                    />
                    <span className="w-11 text-right">
                      {formatPercent(l.used)}
                    </span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line font-semibold [&>td]:h-10 [&>td]:px-3">
              <td>Total</td>
              <td className="text-right">{formatRWF(row.budget)}</td>
              <td className="text-right max-md:hidden">
                {formatRWF(row.spent)}
              </td>
              <td className="text-right max-md:hidden">
                {formatRWF(row.committed)}
              </td>
              <td className="text-right">{formatRWF(row.remaining)}</td>
              <td className="max-sm:hidden" />
            </tr>
          </tfoot>
        </table>
      </div>
      {row.commits.length ? (
        <div className="text-[13px]">
          <p className="mb-1 font-medium">Committed</p>
          <ul className="flex flex-col gap-1">
            {row.commits.map((c) => (
              <li key={c.ref} className="flex justify-between gap-3">
                <Link
                  href={c.href}
                  className="truncate text-brand hover:underline"
                >
                  {c.ref} · {c.title}
                </Link>
                <span className="tabular-nums">{formatRWF(c.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        onClick={onChange}
      >
        Change this budget
      </Button>
    </div>
  );
}

function BudgetChangeModal({
  overview,
  initialDept,
  direct,
  onClose,
}: {
  overview: Overview;
  initialDept: DepartmentId;
  direct: boolean;
  onClose: () => void;
}) {
  const { user } = useSession();
  const [f, setF] = useState<
    Omit<BudgetChange, "amount" | "fiscalYear"> & { amount: string }
  >({
    departmentId:
      user?.role === "department-manager" && user.department
        ? (user.department as DepartmentId)
        : initialDept,
    type: "increase",
    toCode: "",
    amount: "",
    reason: "",
  });
  const [busy, setBusy] = useState(false);
  const row = overview.rows.find((r) => r.departmentId === f.departmentId);
  const lines = (row?.lines ?? []).map((l) => ({
    value: l.ledgerCode,
    label: `${l.name} · ${formatRWF(l.left)} left`,
  }));
  const amount = Number(f.amount.replace(/[^\d]/g, ""));
  const save = async () => {
    setBusy(true);
    try {
      await financeApi.changeBudget({
        ...f,
        amount,
        fiscalYear: overview.fy,
        fromCode: f.type === "move" ? f.fromCode : undefined,
      });
      notify.success(
        direct
          ? `${departments[f.departmentId].label} budget updated.`
          : "Request sent to the finance manager.",
      );
      onClose();
    } catch (e) {
      notify.error("Couldn't change the budget.", {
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
      title={direct ? "Budget change" : "Request a budget change"}
      description={`FY ${overview.fy}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={save}
            disabled={
              busy ||
              !amount ||
              !f.toCode ||
              !f.reason.trim() ||
              (f.type === "move" && !f.fromCode)
            }
          >
            {direct ? "Apply change" : "Send request"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Department" htmlFor="bc-dept">
          <SimpleSelect
            id="bc-dept"
            value={f.departmentId}
            onChange={(v) =>
              setF({ ...f, departmentId: v, toCode: "", fromCode: undefined })
            }
            options={DEPT_OPTIONS.filter((d) =>
              overview.rows.some((r) => r.departmentId === d.value),
            )}
          />
        </FormField>
        <SegmentedControl
          aria-label="Change type"
          value={f.type}
          onChange={(type) => setF({ ...f, type })}
          segments={[
            { value: "increase", label: "Increase" },
            { value: "decrease", label: "Decrease" },
            { value: "move", label: "Move" },
          ]}
        />
        {f.type === "move" ? (
          <FormField label="Move from" htmlFor="bc-from" required>
            <SimpleSelect
              id="bc-from"
              value={f.fromCode ?? ""}
              onChange={(v) => setF({ ...f, fromCode: v })}
              options={lines}
              placeholder="Pick a line"
            />
          </FormField>
        ) : null}
        <FormField
          label={f.type === "move" ? "Move to" : "Line"}
          htmlFor="bc-to"
          required
        >
          <SimpleSelect
            id="bc-to"
            value={f.toCode}
            onChange={(v) => setF({ ...f, toCode: v })}
            options={lines}
            placeholder="Pick a line"
          />
        </FormField>
        <FormField label="Amount (RWF)" htmlFor="bc-amt" required>
          <Input
            id="bc-amt"
            inputMode="numeric"
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value })}
            placeholder="0"
          />
        </FormField>
        <FormField
          label="Why"
          htmlFor="bc-why"
          required
          helper="Approvers see this."
        >
          <Textarea
            id="bc-why"
            value={f.reason}
            onChange={(e) => setF({ ...f, reason: e.target.value })}
            rows={3}
          />
        </FormField>
        {!direct ? (
          <p className="text-sm text-ink-3">
            Department managers can&apos;t change budgets directly — this goes to the
            finance manager.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
