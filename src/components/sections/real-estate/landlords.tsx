"use client";

import { AccountPicker } from "@/components/sections/shared/account-picker";
import { createColumnHelper } from "@tanstack/react-table";
import {
  BanknoteIcon,
  Building2Icon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleAlertIcon,
  ClockIcon,
  FileTextIcon,
  HistoryIcon,
  HourglassIcon,
  KeyRoundIcon,
  PercentIcon,
  PrinterIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  WalletIcon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { ListCard, Panel, SummaryStrip } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { PaperDocument } from "@/components/blocks/documents";
import { EntityHeader } from "@/components/blocks/entity-header";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { LedgerPaymentModal } from "@/components/sections/shared/payments";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import { Tracker } from "@/components/blocks/timeline";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { Logo } from "@/components/ui/identity";
import { PersonCell, StatTile } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StockImage } from "@/components/ui/stock-image";
import { Switch } from "@/components/ui/switch";
import {
  realEstateApi,
  useMutation,
  useQuery,
  type ApiError,
} from "@/data/api";
import { everyPage, useCursorList } from "@/hooks/use-cursor-list";
import { daysBetween, periodOf, today } from "@/data/clock";
import { imageFor } from "@/data/media";
import {
  monthName,
  prevPeriod,
  type PayoutState,
  type Statement,
} from "@/data/selectors";
import type { Payout } from "@/domain/real-estate";
import { check } from "@/domain/permissions";
import { withinLimit } from "@/domain/rules";
import { ROLE_LABELS } from "@/domain/people";
import { errorText, notify } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatDate,
  formatPercent,
  formatRWF,
} from "@/lib/format";
import { parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { MonthStepper } from "./overview";
import { maskPhone } from "./unit-panel";

type Summary = Awaited<
  ReturnType<typeof realEstateApi.listLandlordSummaries>
>[number];
const col = createColumnHelper<typeof dataTableFeatures, Summary>();

const PAYOUT_CHIP: Record<
  Payout["status"],
  { label: string; tone: "success" | "warning" | "info"; icon: ReactNode }
> = {
  paid: { label: "Paid", tone: "success", icon: <CheckCircle2Icon /> },
  "pending-approval": {
    label: "Awaiting approval",
    tone: "warning",
    icon: <HourglassIcon />,
  },
  approved: { label: "Approved · to pay", tone: "info", icon: <ClockIcon /> },
  rejected: { label: "Rejected", tone: "warning", icon: <XCircleIcon /> },
};
export function PayoutChip({
  status,
  late,
}: {
  status: Payout["status"];
  late?: number;
}) {
  const s = PAYOUT_CHIP[status];
  return (
    <Chip tone={s.tone} className="[&_svg]:size-3">
      {s.icon}
      {s.label}
      {late ? ` (${late} day${late === 1 ? "" : "s"} late)` : ""}
    </Chip>
  );
}

/** /real-estate/landlords: who we manage for, what we hold for them and last month's payout. */
export function LandlordsList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates({ q: { ...parseAsString, default: "" } });
  const filters = { q: q.q.trim() || undefined };
  const data = useCursorList(realEstateApi.pageLandlordSummaries, filters, 25);
  const rows = data.table.data;
  const period = periodOf(today());
  const prev = rows[0]?.last.period;
  const columns = col.columns([
    col.accessor((r) => r.landlord.name, {
      id: "name",
      header: "Landlord",
      cell: (c) => (
        <PersonCell
          name={c.getValue()}
          meta={
            c.row.original.landlord.tin
              ? `TIN ${c.row.original.landlord.tin}`
              : "Individual"
          }
        />
      ),
    }),
    col.accessor((r) => r.properties.length, {
      id: "props",
      header: "Properties",
      enableSorting: false,
      cell: (c) =>
        c.row.original.properties.map((p) => p.name).join(", ") || "–",
      meta: { hideBelow: "lg" },
    }),
    col.accessor((r) => r.occupied / Math.max(1, r.units), {
      id: "units",
      header: "Units",
      enableSorting: false,
      cell: (c) => (
        <span className="tabular-nums">
          {c.row.original.occupied}/{c.row.original.units} ·{" "}
          {formatPercent(c.getValue())}
        </span>
      ),
      meta: { hideBelow: "md" },
    }),
    col.accessor((r) => r.current.collected, {
      id: "collected",
      header: `Collected ${monthName(period).slice(0, 3)}`,
      enableSorting: false,
      cell: (c) => (
        <span className="tabular-nums">{formatRWF(c.getValue())}</span>
      ),
      meta: { numeric: true },
    }),
    col.accessor((r) => r.last.remaining, {
      id: "owed",
      header: `${prev ? monthName(prev).slice(0, 3) : "Last"} payout`,
      enableSorting: false,
      cell: (c) => {
        const r = c.row.original;
        const p = r.state.payout;
        return (
          <span className="flex flex-col items-end gap-1">
            <span className="font-medium tabular-nums">
              {formatRWF(p?.net ?? r.last.remaining)}
            </span>
            {p ? (
              <PayoutChip status={p.status} />
            ) : r.state.state === "ready" ? (
              <Chip tone="warning">Not raised</Chip>
            ) : (
              <Chip>Nothing owed</Chip>
            )}
          </span>
        );
      },
      meta: { numeric: true },
    }),
    col.accessor((r) => r.landlord.paymentDay, {
      id: "day",
      header: "Pays on",
      enableSorting: false,
      cell: (c) => `Day ${c.getValue()}`,
      meta: { hideBelow: "xl" },
    }),
  ]);
  return (
    <ListPage
      title="Landlords"
      count={data.total}
      description="Owners we manage property for. Open one for the monthly statement and payout."
      actions={
        <ExportMenu
          title="Landlords"
          module="real-estate"
          noun="landlords"
          rows={() => everyPage(realEstateApi.pageLandlordSummaries, filters)}
          count={data.total}
          columns={[
            { header: "Landlord", value: (r) => r.landlord.name },
            { header: "TIN", value: (r) => r.landlord.tin ?? "" },
            { header: "Properties", value: (r) => r.properties.length },
            { header: "Units", value: (r) => r.units },
            { header: "Occupied", value: (r) => r.occupied },
            {
              header: "Collected this month",
              value: (r) => r.current.collected,
            },
          ]}
        />
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Search landlords",
          }}
          resultCount={data.total}
          noun="landlords"
        />
      }
      error={data.error && !data.data ? data.error : undefined}
      onRetry={data.retry}
    >
      <DataTable
        views="landlords"
        exportName="Landlords"
        {...data.table}
        columns={columns}
        getRowId={(r) => r.landlord.id}
        onRowClick={(r) =>
          router.push(`/real-estate/landlords/${r.landlord.slug}`)
        }
        caption="Landlords"
        empty={
          <NoResultsState
            icon={<KeyRoundIcon />}
            title="No landlords match this search"
            description="Clear the search to see everyone."
            onClear={() => setQ({ q: null })}
          />
        }
        mobileCard={(r) => (
          <div className="flex items-center justify-between gap-3">
            <PersonCell
              name={r.landlord.name}
              meta={`${r.properties.length} propert${r.properties.length === 1 ? "y" : "ies"} · ${r.occupied}/${r.units} units`}
            />
            <span className="text-right text-sm font-medium tabular-nums">
              {formatRWF(r.current.collected)}
            </span>
          </div>
        )}
      />
    </ListPage>
  );
}

// ───────────── Payout calculation ─────────────

type Line = {
  key: string;
  icon: ReactNode;
  label: string;
  sub?: string;
  amount: number;
  prev?: number;
  children?: ReactNode;
};

/** The statement as a waterfall: each line signed, expandable lines show their parts. */
export function PayoutWaterfall({
  s,
  prev,
  compare,
}: {
  s: Statement;
  prev?: Statement;
  compare?: boolean;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // Companies by full name, people by first name ("Amount owed to Marie").
  const first = s.landlord.tin
    ? s.landlord.name
    : s.landlord.name.split(" ")[0];
  const rate = s.collected
    ? s.commission / s.collected
    : s.landlord.commissionBps / 10_000;
  const lines: Line[] = [
    {
      key: "rent",
      icon: <WalletIcon />,
      label: "Rent collected",
      sub: `${s.byProperty.reduce((n, p) => n + p.payments, 0)} payments · ${s.byProperty.filter((p) => p.collected).length} properties`,
      amount: s.collected,
      prev: prev?.collected,
      children: (
        <ul className="divide-y divide-divider rounded-control border border-line bg-surface text-sm">
          {s.byProperty.map((p) => (
            <li
              key={p.property.id}
              className="flex justify-between gap-3 px-3 py-2"
            >
              <Link
                href={`/real-estate/properties/${p.property.slug}/money`}
                className="hover:underline"
              >
                {p.property.name} · {p.payments} payments
              </Link>
              <span className="tabular-nums">{formatRWF(p.collected)}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "fee",
      icon: <PercentIcon />,
      label: `Commission ${formatPercent(rate, (rate * 100) % 1 ? 1 : 0)}`,
      sub: "On rent collected, per agreement",
      amount: -s.commission,
      prev: prev && -prev.commission,
    },
    {
      key: "exp",
      icon: <WrenchIcon />,
      label: "Repairs charged to the landlord",
      sub: `${s.expenses.length} closed ticket${s.expenses.length === 1 ? "" : "s"}`,
      amount: -s.expensesTotal,
      prev: prev && -prev.expensesTotal,
      children: s.expenses.length ? (
        <ul className="divide-y divide-divider rounded-control border border-line bg-surface text-sm">
          {s.expenses.map((m) => (
            <li key={m.id} className="flex justify-between gap-3 px-3 py-2">
              <Link
                href={`/real-estate/maintenance/${m.ref}`}
                className="hover:underline"
              >
                {m.ref} · {m.title}
                {m.vendor ? (
                  <span className="text-ink-4"> · {m.vendor}</span>
                ) : null}
              </Link>
              <span className="tabular-nums">{formatRWF(m.cost!)}</span>
            </li>
          ))}
        </ul>
      ) : undefined,
    },
    {
      key: "carry",
      icon: <HistoryIcon />,
      label: "Previous balance",
      sub: s.carried
        ? `Carried from ${monthName(prevPeriod(s.period))}`
        : "Nothing carried over",
      amount: s.carried,
      prev: prev?.carried,
    },
  ];
  if (s.raised)
    lines.push({
      key: "paid",
      icon: <BanknoteIcon />,
      label: "Payouts already raised",
      sub: s.payouts
        .map((p) => `${p.ref} · ${PAYOUT_CHIP[p.status].label.toLowerCase()}`)
        .join(" · "),
      amount: -s.raised,
    });
  const toggle = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  return (
    <div className="flex flex-col gap-1">
      {lines.map((l) => (
        <div
          key={l.key}
          className={cn("rounded-card", l.key === "rent" && "bg-subtle")}
        >
          <div className="flex items-center gap-3 px-3 py-3">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-control border border-line bg-surface text-ink-3 [&_svg]:size-4"
            >
              {l.icon}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{l.label}</div>
              {l.sub ? (
                <div className="truncate text-xs text-ink-4">{l.sub}</div>
              ) : null}
            </div>
            {compare && l.prev !== undefined ? (
              <span
                className="w-28 text-right text-xs text-ink-4 tabular-nums max-sm:hidden"
                title="Previous month"
              >
                {signed(l.prev)}
              </span>
            ) : null}
            <span
              className={cn(
                "w-32 text-right font-semibold tabular-nums",
                l.amount < 0 && "text-ink-2",
              )}
            >
              {signed(l.amount)}
            </span>
            {l.children ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-expanded={!!open[l.key]}
                aria-label={`${open[l.key] ? "Hide" : "Show"} ${l.label.toLowerCase()} details`}
                onClick={() => toggle(l.key)}
              >
                <ChevronDownIcon
                  className={cn(
                    "transition-transform",
                    open[l.key] && "rotate-180",
                  )}
                />
              </Button>
            ) : (
              <span className="w-8" />
            )}
          </div>
          {l.children && open[l.key] ? (
            <div className="px-3 pb-3 sm:pl-15">{l.children}</div>
          ) : null}
        </div>
      ))}
      <div className="mt-2 flex flex-wrap items-end justify-between gap-2 rounded-card bg-brand-tint px-4 py-4">
        <div>
          <div className="text-sm font-semibold">
            {s.remaining < 0 ? `${first} owes PEC` : `Amount owed to ${first}`}
          </div>
          <div className="text-xs text-ink-3 tabular-nums">
            {[
              formatRWF(s.collected),
              `− ${formatRWF(s.commission)}`,
              `− ${formatRWF(s.expensesTotal)}`,
              s.carried
                ? `${s.carried < 0 ? "−" : "+"} ${formatRWF(Math.abs(s.carried))}`
                : null,
              s.raised ? `− ${formatRWF(s.raised)}` : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </div>
        </div>
        <div className="text-[clamp(1.25rem,3vw,1.75rem)] font-semibold tabular-nums">
          {formatRWF(Math.abs(s.remaining), true)}
        </div>
      </div>
    </div>
  );
}
const signed = (n: number) =>
  n === 0 ? "0" : `${n > 0 ? "+" : "−"} ${formatRWF(Math.abs(n))}`;

// ───────────── Payout action card ─────────────

type StatementData = Awaited<
  ReturnType<typeof realEstateApi.getLandlordStatement>
>;

/** "Ready to pay" card: one primary action whose label follows the state and the user's limit. */
export function PayoutActionCard({ d }: { d: StatementData }) {
  const { user } = useSession();
  const s = d.statement;
  const canRaise = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const canPay = useCan("transactions", "create");
  const [method, setMethod] = useState<"bank" | "momo">("bank");
  const [partial, setPartial] = useState(false);
  const [confirm, setConfirm] = useState<Payout>();
  const [accountId, setAccountId] = useState<string>();
  const raise = useMutation(realEstateApi.requestPayout);
  const pay = useMutation(realEstateApi.payPayout);
  const state: PayoutState = d.card.state;
  const amount = s.remaining;
  const direct =
    !!user &&
    check(user, "transactions", "approve", { amount }).ok &&
    withinLimit(user.role, amount, user.approvalLimit);
  const route = user && !direct ? d.route : [];
  const firstApprover = route[0]
    ? route[0] === "finance-manager"
      ? "Finance"
      : ROLE_LABELS[route[0]]
    : undefined;
  const financeLimit = 5_000_000;
  const methodRow = (m: "bank" | "momo") =>
    m === "bank" ? (
      <>
        <BanknoteIcon className="size-4 text-ink-3" /> {d.landlord.bank.name} ·{" "}
        {d.landlord.bank.accountMasked}
      </>
    ) : (
      <>
        <SmartphoneIcon className="size-4 text-ink-3" /> MoMo ·{" "}
        {maskPhone(d.landlord.contact.phone) ?? "no number"}
      </>
    );

  const doRaise = async (amt?: number, note?: string) => {
    try {
      const r = await raise.run({
        landlordId: d.landlord.id,
        period: s.period,
        method,
        ...(amt && { amount: amt }),
        ...(note && { note }),
      });
      if (r.route.length)
        notify.success(
          `Payout request sent to ${r.route[0] === "finance-manager" ? "Finance" : ROLE_LABELS[r.route[0]!]} for approval`,
          `${r.payout.ref} · ${formatRWF(r.payout.net, true)}`,
        );
      else if (canPay) setConfirm(r.payout);
      else
        notify.success(
          `Payout ${r.payout.ref} approved`,
          "Finance will pay it.",
        );
      setPartial(false);
    } catch (e) {
      notify.error("Couldn't raise the payout.", { description: errorText(e) });
    }
  };
  const doPay = async (p: Payout) => {
    setConfirm(undefined);
    await notify
      .promise(pay.run(p.id, accountId), {
        loading: `Paying ${formatRWF(p.net, true)} to ${d.landlord.name}…`,
        success: (r) =>
          `${formatRWF(r.amount, true)} paid to ${r.landlord} · ${r.ref}`,
        error: (e) =>
          `Payout failed. ${errorText(e)} No money left the account — try again.`,
      })
      .catch(() => undefined);
  };

  const head: Record<
    PayoutState,
    {
      tone: "success" | "warning" | "info" | "neutral" | "danger";
      label: string;
      icon: ReactNode;
    }
  > = {
    ready: {
      tone: "success",
      label: "Ready to pay",
      icon: <CheckCircle2Icon />,
    },
    awaiting: {
      tone: "warning",
      label: "Awaiting approval",
      icon: <HourglassIcon />,
    },
    approved: {
      tone: "info",
      label: "Approved · pay now",
      icon: <ShieldCheckIcon />,
    },
    paid: { tone: "success", label: "Paid", icon: <CheckCircle2Icon /> },
    nothing: {
      tone: "neutral",
      label: "Nothing to pay",
      icon: <CircleAlertIcon />,
    },
    negative: {
      tone: "danger",
      label: "Landlord owes PEC",
      icon: <CircleAlertIcon />,
    },
  };
  // Approver asked for info: distinct from a plain wait (P5); the request sits with the requester.
  const asked =
    state === "awaiting"
      ? d.approvals.find((a) => a.decision === "changes-requested")
      : undefined;
  const h = asked
    ? {
        tone: "danger" as const,
        label: "Info requested",
        icon: <CircleAlertIcon />,
      }
    : head[state];
  const shown =
    state === "awaiting" || state === "approved" || state === "paid"
      ? d.card.payout!.net
      : Math.abs(amount);
  const late = daysBetween(s.dueDate, today());
  return (
    <section
      aria-label="Payout"
      className={cn(
        "@container flex flex-col gap-3 rounded-card border bg-surface p-5 shadow-xs",
        state === "ready" || state === "approved"
          ? "border-brand/40 ring-1 ring-brand/20"
          : "border-line",
      )}
    >
      <Chip tone={h.tone} className="self-start [&_svg]:size-3">
        {h.icon}
        {h.label}
      </Chip>
      <div aria-live="polite">
        <div className="text-[clamp(1.5rem,9cqi,2rem)] leading-tight font-semibold tabular-nums">
          {formatRWF(shown, true)}
        </div>
        <div className="text-sm text-ink-3">
          {state === "paid" && d.card.payout?.paidAt
            ? `Paid ${formatDate(d.card.payout.paidAt, "medium")} · ${d.card.payout.ref}`
            : state === "negative"
              ? `Deducted from ${monthName(nextMonth(s.period))}`
              : state === "nothing"
                ? `No rent collected for ${monthName(s.period)} yet.`
                : `Due ${formatDate(s.dueDate, "medium")}${late > 0 ? ` · ${late} days late` : ""}`}
        </div>
      </div>
      {state === "ready" ? (
        <>
          <FormField label="Pay to">
            <SegmentedControl
              aria-label="Payout method"
              size="sm"
              value={method}
              onChange={setMethod}
              segments={[
                { value: "bank", label: "Bank" },
                { value: "momo", label: "MoMo" },
              ]}
            />
          </FormField>
          <div className="flex items-center gap-2 rounded-control border border-line px-3 py-2 text-sm">
            {methodRow(method)}
          </div>
          {!direct && canRaise ? (
            <p className="flex gap-2 rounded-control bg-warning-soft px-3 py-2 text-xs text-ink-2">
              <CircleAlertIcon className="size-4 shrink-0 text-warning" />
              {amount > financeLimit
                ? `Payouts over ${formatRWF(financeLimit)} RWF need Finance and CEO approval.`
                : `Payouts above your limit go to ${firstApprover ?? "Finance"} for approval.`}
            </p>
          ) : null}
          {canRaise || canPay ? (
            <>
              <Button onClick={() => doRaise()} disabled={raise.pending}>
                {raise.pending
                  ? "Sending…"
                  : direct
                    ? canPay
                      ? "Pay landlord"
                      : "Approve payout"
                    : `Request payout approval (${firstApprover ?? "Finance"})`}
              </Button>
              <Button variant="outline" onClick={() => setPartial(true)}>
                Pay partial amount
              </Button>
            </>
          ) : (
            <p className="text-xs text-ink-4">
              The property manager raises payouts; Finance pays them.
            </p>
          )}
        </>
      ) : null}
      {asked ? (
        <p className="rounded-control bg-danger-soft px-3 py-2 text-xs text-ink-2">
          {asked.approverRole === "finance-manager"
            ? "Finance"
            : ROLE_LABELS[asked.approverRole]}{" "}
          asked for more information
          {asked.comment ? `: “${asked.comment}”` : "."}
        </p>
      ) : null}
      {state === "awaiting" ? (
        <>
          <Tracker
            steps={[
              { label: "Requested", state: "done" },
              ...d.approvals.map((a) => ({
                label:
                  a.approverRole === "finance-manager"
                    ? "Finance"
                    : ROLE_LABELS[a.approverRole],
                meta:
                  a.decision === "approved"
                    ? "Approved"
                    : a.decision === "pending"
                      ? "Waiting"
                      : a.decision === "changes-requested"
                        ? "Info requested"
                        : a.decision,
                state:
                  a.decision === "approved"
                    ? ("done" as const)
                    : a.decision === "changes-requested"
                      ? ("blocked" as const)
                      : a.decision === "pending" &&
                          d.approvals.find((x) => x.decision === "pending")
                            ?.id === a.id
                        ? ("current" as const)
                        : ("upcoming" as const),
              })),
              { label: "Paid", state: "upcoming" },
            ]}
          />
          <Button asChild variant="outline">
            <Link
              href={`/dashboard?approval=${d.approvals.find((a) => a.decision === "pending")?.id ?? ""}`}
            >
              Open approval
            </Link>
          </Button>
        </>
      ) : null}
      {state === "approved" ? (
        canPay ? (
          <Button
            onClick={() => setConfirm(d.card.payout)}
            disabled={pay.pending}
          >
            {pay.pending ? "Paying…" : "Pay now"}
          </Button>
        ) : (
          <p className="text-sm text-ink-3">
            Approved. Finance will pay it on the due date.
          </p>
        )
      ) : null}
      {state === "paid" && d.card.payout?.transactionId ? (
        <p className="text-xs text-ink-4">
          Booked to Landlord payouts (5100) ·{" "}
          {d.transactionRef}
        </p>
      ) : null}
      {partial ? (
        <LedgerPaymentModal
          open
          onOpenChange={(o) => !o && setPartial(false)}
          title="Pay a partial amount"
          description="The rest carries over to next month's statement."
          submitLabel="Continue"
          maxAmount={amount}
          note={{
            label: "Reason",
            required: true,
            placeholder: "e.g. Advance requested by the landlord",
          }}
          onSubmit={(p) => doRaise(p.amount, p.note!)}
        />
      ) : null}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && (setConfirm(undefined), setAccountId(undefined))}
        title={`Pay ${confirm ? formatRWF(confirm.net, true) : ""} to ${d.landlord.name}?`}
        description={`From ${confirm?.method === "momo" ? "MTN MoMo float" : "BK Main"} to ${confirm?.method === "momo" ? `MoMo ${maskPhone(d.landlord.contact.phone) ?? ""}` : `${d.landlord.bank.name} ${d.landlord.bank.accountMasked}`}. This can't be undone here.`}
        confirmLabel="Pay landlord"
        onConfirm={() => confirm && doPay(confirm)}
      >
        {confirm ? <AccountPicker method={confirm.method ?? "bank"} value={accountId} onChange={setAccountId} /> : null}
      </ConfirmDialog>
    </section>
  );
}
const nextMonth = (p: string) =>
  p.endsWith("-12")
    ? `${Number(p.slice(0, 4)) + 1}-01`
    : `${p.slice(0, 5)}${String(Number(p.slice(5)) + 1).padStart(2, "0")}`;

// ───────────── Landlord page (S15) ─────────────

/** /real-estate/landlords/[slug]?period=: header, year strip, statement waterfall and the payout card. */
export function LandlordDetail({ slug }: { slug: string }) {
  const [q, setQ] = useQueryStates({
    period: { ...parseAsString, default: periodOf(today()) },
    compare: { ...parseAsString, default: "" },
  });
  const data = useQuery(
    () => realEstateApi.getLandlordStatement(slug, q.period),
    [slug, q.period],
  );
  if (data.error && !data.data)
    return (data.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This landlord doesn't exist."
        action={
          <Button asChild variant="outline">
            <Link href="/real-estate/landlords">Back to landlords</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the statement"
        description={errorText(data.error)}
        onRetry={data.retry}
      />
    );
  if (!data.data) return <LinesSkeleton rows={12} />;
  const d = data.data;
  const s = d.statement;
  const l = d.landlord;
  const year = d.months.filter((m) =>
    m.period.startsWith(q.period.slice(0, 4)),
  );
  const units = d.properties.reduce((n, p) => n + p.occupancy.total, 0);
  const occ = d.properties.reduce((n, p) => n + p.occupancy.occupied, 0);
  const paidYear = d.history
    .filter(
      (p) => p.status === "paid" && p.paidAt?.startsWith(q.period.slice(0, 4)),
    )
    .reduce((n, p) => n + p.net, 0);
  const dueIn = daysBetween(today(), s.dueDate);
  return (
    <DetailPage
      header={
        <EntityHeader
          name={l.name}
          title={l.name}
          subtitle={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{l.tin ? `Company · TIN ${l.tin}` : "Individual"}</span>
              {l.contact.phone ? (
                <span>{maskPhone(l.contact.phone)}</span>
              ) : null}
              {l.contact.email ? <span>{l.contact.email}</span> : null}
              <span>
                Pays to {l.bank.name} {l.bank.accountMasked} · day{" "}
                {l.paymentDay}
              </span>
              <span>
                Agreement: {formatPercent(l.commissionBps / 10_000)} of
                collected rent
              </span>
            </span>
          }
          actions={
            <Button asChild variant="outline">
              <Link
                href={`/real-estate/landlords/${l.slug}/statement?period=${q.period}`}
              >
                <PrinterIcon /> Statement PDF
              </Link>
            </Button>
          }
        />
      }
      aside={
        <>
          <PayoutActionCard d={d} />
          <ListCard
            title="Payout history"
            icon={<HistoryIcon />}
            count={d.history.length}
          >
            {d.history.length ? (
              <ul className="divide-y divide-divider text-sm">
                {d.history.slice(0, 6).map((p) => {
                  const late = p.paidAt
                    ? daysBetween(
                        `${nextMonth(p.period)}-${String(l.paymentDay).padStart(2, "0")}`,
                        p.paidAt.slice(0, 10),
                      )
                    : 0;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setQ({ period: p.period })}
                        className="flex w-full items-center gap-2 py-2 text-left hover:bg-subtle"
                      >
                        <span className="w-20 font-medium">
                          {monthName(p.period).replace(/ \d+$/, "").slice(0, 3)}{" "}
                          {p.period.slice(0, 4)}
                        </span>
                        <span className="flex-1 text-xs text-ink-4">
                          {p.paidAt ? formatDate(p.paidAt, "short") : p.ref}
                        </span>
                        <span className="tabular-nums">{formatRWF(p.net)}</span>
                        <PayoutChip
                          status={p.status}
                          late={late > 0 ? late : undefined}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-2 text-sm text-ink-4">No payouts yet.</p>
            )}
          </ListCard>
          <ListCard
            title="Properties"
            icon={<Building2Icon />}
            count={d.properties.length}
          >
            <ul className="flex flex-col gap-3">
              {d.properties.map(({ property: p, occupancy: o }) => (
                <li key={p.id}>
                  <Link
                    href={`/real-estate/properties/${p.slug}`}
                    className="flex items-center gap-3 rounded-control hover:bg-subtle"
                  >
                    <StockImage
                      src={imageFor("properties", p.id)}
                      alt=""
                      ratio="4/3"
                      className="w-20 shrink-0 rounded-control"
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {p.name}
                      </span>
                      <span className="text-xs text-ink-4">
                        {o.occupied}/{o.total} units ·{" "}
                        {formatCompactRWF(
                          s.byProperty.find((b) => b.property.id === p.id)
                            ?.collected ?? 0,
                        )}{" "}
                        RWF this month
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </ListCard>
        </>
      }
    >
      <SummaryStrip>
        <StatTile
          label="Properties"
          value={d.properties.length}
          sub={`${d.tenants} running leases`}
        />
        <StatTile
          label="Units"
          value={units}
          sub={`${formatPercent(occ / Math.max(1, units))} occupied`}
        />
        <StatTile
          label={`Collected ${q.period.slice(0, 4)}`}
          value={`${formatCompactRWF(year.reduce((n, m) => n + m.collected, 0))} RWF`}
          sub="Rent, cash basis"
        />
        <StatTile
          label={`Paid out ${q.period.slice(0, 4)}`}
          value={`${formatCompactRWF(paidYear)} RWF`}
          sub={`${d.history.filter((p) => p.status === "paid" && p.paidAt?.startsWith(q.period.slice(0, 4))).length} payouts`}
        />
      </SummaryStrip>
      <div className="flex flex-wrap items-center gap-3">
        <MonthStepper
          value={q.period}
          onChange={(period) => setQ({ period })}
        />
        {s.remaining > 0 && d.card.state !== "paid" ? (
          <Chip
            tone={dueIn < 0 ? "danger" : "warning"}
            className="[&_svg]:size-3"
          >
            <ClockIcon /> Payout due {formatDate(s.dueDate, "medium")} ·{" "}
            {dueIn < 0
              ? `${-dueIn} days late`
              : dueIn === 0
                ? "today"
                : `in ${dueIn} days`}
          </Chip>
        ) : null}
        {d.prev ? (
          <label className="ml-auto flex items-center gap-2 text-sm text-ink-3">
            <Switch
              checked={q.compare === "1"}
              onCheckedChange={(v) => setQ({ compare: v ? "1" : null })}
            />
            Compare with {monthName(d.prev.period).split(" ")[0]}
          </label>
        ) : null}
      </div>
      <Panel
        title={`Payout calculation · ${monthName(s.period)}`}
        icon={<FileTextIcon />}
      >
        {s.collected || s.expensesTotal || s.carried ? (
          <PayoutWaterfall s={s} prev={d.prev} compare={q.compare === "1"} />
        ) : (
          <EmptyState
            icon={<WalletIcon />}
            title={`No rent collected for ${monthName(s.period)} yet.`}
            description="The payout is calculated as payments come in."
          />
        )}
        <p className="mt-3 flex items-center gap-2 text-xs text-ink-4">
          <ShieldCheckIcon className="size-4 text-success" /> Every line links
          to its payments and repair tickets. Withholding tax on rent: none set
          (confirm with Finance).
        </p>
      </Panel>
    </DetailPage>
  );
}

// ───────────── Printable statement ─────────────

/** /real-estate/landlords/[slug]/statement?period=: the statement as a paper document. */
export function LandlordStatementDoc({ slug }: { slug: string }) {
  const company = useQuery(() => realEstateApi.getLetterhead(), []).data;
  const [q] = useQueryStates({
    period: { ...parseAsString, default: periodOf(today()) },
  });
  const data = useQuery(
    () => realEstateApi.getLandlordStatement(slug, q.period),
    [slug, q.period],
  );
  if (data.error && !data.data)
    return (
      <ErrorState
        title="Couldn't load the statement"
        description={errorText(data.error)}
        onRetry={data.retry}
      />
    );
  if (!data.data || !company) return <LinesSkeleton rows={10} />;
  const { statement: s, landlord: l } = data.data;
  const row = (label: string, amount: number, strong?: boolean) => (
    <tr
      className={
        strong ? "border-t-2 border-ink font-semibold" : "border-t border-line"
      }
    >
      <td className="py-2">{label}</td>
      <td className="py-2 text-right whitespace-nowrap tabular-nums">
        {signed(amount)}
      </td>
    </tr>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button asChild variant="outline">
          <Link href={`/real-estate/landlords/${l.slug}?period=${q.period}`}>
            Back to {l.name}
          </Link>
        </Button>
        <Button onClick={() => window.print()}>
          <PrinterIcon /> Print
        </Button>
      </div>
      <PaperDocument className="mx-auto flex w-full max-w-3xl flex-col gap-6 print:aspect-auto">
        <header className="flex items-start justify-between gap-4">
          <div>
            <Logo />
            <div className="mt-2 text-xs text-ink-4">
              {company.name} · TIN {company.tin}
              <br />
              {company.address}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xl font-semibold">Landlord statement</div>
            <div className="text-sm">{monthName(s.period)}</div>
            <div className="text-xs text-ink-4">
              Issued {formatDate(today(), "long")}
            </div>
          </div>
        </header>
        <section className="border-y border-line py-3 text-sm">
          <div className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
            Landlord
          </div>
          <div className="font-medium">{l.name}</div>
          <div className="text-ink-3">
            {l.tin ? `TIN ${l.tin} · ` : ""}
            {l.bank.name} {l.bank.accountMasked}
          </div>
        </section>
        <table className="w-full text-sm">
          <caption className="sr-only">Statement lines</caption>
          <tbody>
            {s.byProperty
              .filter((p) => p.collected)
              .map((p) => (
                <tr key={p.property.id} className="text-ink-3">
                  <td className="py-1 pl-4">
                    {p.property.name} ({p.payments} payments)
                  </td>
                  <td className="py-1 text-right tabular-nums">
                    {formatRWF(p.collected)}
                  </td>
                </tr>
              ))}
            {row("Rent collected", s.collected)}
            {row("PEC management commission", -s.commission)}
            {s.expenses.map((m) => (
              <tr key={m.id} className="text-ink-3">
                <td className="py-1 pl-4">
                  {m.ref} · {m.title}
                </td>
                <td className="py-1 text-right tabular-nums">
                  −{formatRWF(m.cost!)}
                </td>
              </tr>
            ))}
            {row("Repairs charged", -s.expensesTotal)}
            {row("Previous balance", s.carried)}
            {s.raised ? row("Payouts already raised", -s.raised) : null}
            {row(
              s.remaining < 0 ? "Owed to PEC" : "Amount owed to landlord",
              s.remaining,
              true,
            )}
          </tbody>
        </table>
        <footer className="text-xs text-ink-4">
          Payout due {formatDate(s.dueDate, "long")}. Questions:{" "}
          {company.name} real estate desk.
        </footer>
      </PaperDocument>
    </div>
  );
}
