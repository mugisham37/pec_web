"use client";

/**
 * S61 PAYE & RSSB return for one month. Every figure comes from payroll lines and the tax rates
 * in force (domain/payroll.ts); the late penalty is an estimate and never part of Pay.
 * Flow: post payroll → (accountant) send for approval → mark filed → pay RRA + RSSB.
 */

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  BookCheckIcon,
  CircleCheckIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  SendIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useCan } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { MobileActionBar } from "@/components/blocks/mobile";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import { MetaList } from "@/components/blocks/records";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import {
  PayrollTaxTable,
  RateVersionTable,
  SummaryLine,
  TaxBandsEditor,
  TaxDueSummary,
  type PayrollTaxGroup,
  type SummaryLineData,
} from "@/components/blocks/tax";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ActivityPanel } from "@/components/sections/shared/activity";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { payrollTaxApi, useDb, useQuery } from "@/data/api";
import { payeFileErrors, type PayeFileInput } from "@/data/api/payroll-tax";
import { today } from "@/data/clock";
import { accountBalance } from "@/data/selectors/finance";
import type { PayeRow } from "@/data/selectors/payroll-tax";
import { csvFileName, downloadCsv, toCsv } from "@/lib/csv";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import {
  parseAsEnum,
  usePanelParam,
  useQueryStates,
} from "@/lib/url-state";
import { cn } from "@/lib/utils";

const TABS = ["employees", "rates", "payments", "history"] as const;
type Tab = (typeof TABS)[number];
const SPEC = { tab: { ...parseAsEnum(TABS), default: "employees" as Tab } };
const MONTH_LONG = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const monthName = (p: string) =>
  MONTH_LONG.format(new Date(`${p}-15T12:00:00Z`));
const pct = (r: number) =>
  `${(r * 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
const tin = (t: string) => t.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");

/** Bank/MoMo accounts that can pay RRA/RSSB, with balances. */
export function usePayAccounts() {
  const db = useDb();
  return db.accounts
    .filter((a) => a.kind !== "cash")
    .map((a) => ({
      value: a.id,
      label: `${a.name} · ${formatRWF(accountBalance(db, a.id))}`,
    }));
}

type Data = Awaited<ReturnType<typeof payrollTaxApi.getPayeReturn>>;

export function PayeReturnPage({ period }: { period: string }) {
  const data = useQuery(() => payrollTaxApi.getPayeReturn(period), [period]);
  const [q, setQ] = useQueryStates(SPEC);
  const [empId, openEmp, closeEmp] = usePanelParam("employee");
  const canEdit = useCan("taxes", "edit");
  const accounts = usePayAccounts();
  const [payFrom, setPayFrom] = useState("acc-bk-main");
  const [dialog, setDialog] = useState<"post" | "send" | "file" | "pay">();
  const d = data.data;
  if (data.error && !d)
    return (
      <ErrorState
        size="page"
        title={
          data.error.message.includes("wasn't found")
            ? `There's no PAYE return for ${monthName(period)}`
            : "Couldn't load the PAYE return"
        }
        description={errorText(data.error)}
        onRetry={data.retry}
        secondary={
          <Button variant="outline" asChild>
            <Link href="/taxes?type=paye">Back to taxes</Link>
          </Button>
        }
      />
    );
  if (!d) return <PayeSkeleton />;

  const month = monthName(period);
  const short = month.split(" ")[0]!.slice(0, 3);
  const status = d.status;
  const filed = status !== "draft";
  const approver = d.approval.steps.find((s) => s.decision === "pending");
  const approverName = approver ? d.approverNames[approver.id] : undefined;
  const canPay =
    canEdit &&
    filed &&
    status !== "paid" &&
    (d.canPayDirect || d.approval.state === "approved");
  const needsApproval =
    canEdit &&
    status !== "paid" &&
    !d.canPayDirect &&
    (d.approval.state === "none" || d.approval.state === "rejected");

  /** The one next step, shown as the primary button. */
  const next:
    { label: ReactNode; onClick?: () => void; disabled?: string } | undefined =
    !canEdit || status === "paid"
      ? undefined
      : !d.books.posted
        ? {
            label: (
              <>
                <BookCheckIcon /> Post {short} payroll
              </>
            ),
            onClick: () => setDialog("post"),
          }
        : !d.books.matches
          ? {
              label: "Books don't match",
              disabled:
                "Payroll in the ledger differs from the payroll lines. Check the salary entries.",
            }
          : needsApproval
            ? {
                label: (
                  <>
                    <SendIcon /> Send for approval
                  </>
                ),
                onClick: () => setDialog("send"),
              }
            : !filed
              ? { label: "Mark filed", onClick: () => setDialog("file") }
              : canPay
                ? {
                    label: (
                      <>
                        <WalletIcon /> Pay {formatRWF(d.amount)} RWF
                      </>
                    ),
                    onClick: () => setDialog("pay"),
                  }
                : {
                    label: (
                      <>
                        <ClockIcon /> Waiting for {approverName ?? "approval"}
                      </>
                    ),
                    disabled: "The payment is waiting for approval.",
                  };

  const download = () => {
    const rows = d.rows;
    downloadCsv(
      csvFileName(`PAYE RSSB worksheet ${period}`),
      toCsv(rows, [
        { header: "Employee", value: (r) => r.name },
        { header: "RSSB number", value: (r) => r.rssbNumber ?? "" },
        {
          header: "Department",
          value: (r) =>
            d.groups.find((g) => g.departmentId === r.departmentId)?.label ??
            r.departmentId,
        },
        { header: "Gross", value: (r) => r.gross },
        { header: "PAYE", value: (r) => r.paye },
        { header: "Pension EE", value: (r) => r.pensionEE },
        { header: "Pension ER", value: (r) => r.pensionER },
        { header: "Maternity EE", value: (r) => r.maternityEE },
        { header: "Maternity ER", value: (r) => r.maternityER },
        { header: "Occupational hazards ER", value: (r) => r.hazardsER },
        { header: "CBHI", value: (r) => r.cbhi },
        { header: "Net pay", value: (r) => r.net },
      ]),
    );
    notify.success(
      `PAYE & RSSB worksheet ${short} ${period.slice(0, 4)} downloaded`,
    );
  };

  const groups: PayrollTaxGroup[] = d.groups.map((g) => ({
    label: g.label,
    collapseAfter: g.rows.length > 4 ? 3 : undefined,
    rows: g.rows.map((r) => ({
      ...r,
      warning: r.rssbNumber ? undefined : "No RSSB number",
    })),
  }));
  const t = d.totals;
  const lines: SummaryLineData[] = [
    {
      id: "paye",
      label: "PAYE to RRA",
      amount: d.payeAmount === t.paye ? t.paye : d.payeAmount,
    },
    {
      id: "pension",
      label: "RSSB pension",
      sub: `EE ${formatRWF(t.pensionEE)} + ER ${formatRWF(t.pensionER)}`,
      amount: t.pensionEE + t.pensionER,
    },
    {
      id: "maternity",
      label: "Maternity leave",
      sub: `EE ${formatRWF(t.maternityEE)} + ER ${formatRWF(t.maternityER)}`,
      amount: t.maternityEE + t.maternityER,
    },
    {
      id: "hazards",
      label: "Occupational hazards",
      sub: `Employer ${pct(d.rates.hazardsER)}`,
      amount: t.hazardsER,
    },
    {
      id: "cbhi",
      label: "CBHI",
      sub: `${pct(d.rates.cbhi)} of net pay`,
      amount: t.cbhi,
      hint: "Community-based health insurance: employee share, worked out on pay after PAYE, pension and maternity.",
    },
    ...(d.penaltyEstimate
      ? [
          {
            id: "penalty",
            label: "Late penalty",
            sub: `${d.lateDays} days after the ${formatDate(d.dueDate)} deadline`,
            amount: d.penaltyEstimate,
            estimate: true,
            hint: `${pct(d.rates.latePenalty)} once plus ${pct(d.rates.interestMonthly)} a month. RRA assesses the real amount after filing; it isn't paid here.`,
          },
        ]
      : []),
  ];
  const summary = (
    <TaxDueSummary
      title={status === "paid" ? "What you paid" : "What you'll pay"}
      lines={lines}
      totalLabel={status === "paid" ? "Total paid" : "Total due"}
      notice={
        d.books.matches ? (
          <Callout tone="success">
            Matches the books: {short} payroll posted ·{" "}
            {formatRWF(d.books.salaries)} RWF gross
          </Callout>
        ) : d.books.posted ? (
          <Callout tone="warning">
            The books show {formatRWF(d.books.salaries)} RWF salaries, payroll
            lines {formatRWF(t.gross)} RWF.
          </Callout>
        ) : (
          <Callout tone="warning">
            {short} payroll isn&apos;t posted yet — post it before filing.
          </Callout>
        )
      }
      footer={
        d.previous ? (
          <span className="flex items-center gap-1.5">
            <FileTextIcon className="size-3.5" />{" "}
            {monthName(d.previous.period).replace(/^(\w{3})\w*/, "$1")} · filed{" "}
            {formatDate(d.previous.filedAt)}
            {d.previous.ack ? ` · ref ${d.previous.ack}` : ""}
          </span>
        ) : undefined
      }
    >
      {canPay ? (
        <FormField label="Pay from" helper="Pays RRA and RSSB as two payments.">
          <SimpleSelect
            value={payFrom}
            onChange={setPayFrom}
            options={accounts}
            aria-label="Pay from"
          />
        </FormField>
      ) : null}
    </TaxDueSummary>
  );

  const emp = d.rows.find((r) => r.userId === empId);

  return (
    <div className="flex flex-col gap-5 max-md:pb-24 md:gap-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <Link
            href="/taxes?type=paye"
            className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Back to taxes
          </Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-[clamp(1.5rem,4.2vw,1.875rem)] leading-tight font-semibold">
              PAYE &amp; RSSB · {month}
            </h1>
            <span className="flex flex-wrap gap-1.5">
              <StatusChip
                status={status}
                ready={d.books.matches}
                approval={d.approval.state}
              />
              {d.lateDays > 0 && status === "draft" ? (
                <Chip tone="danger">
                  <ClockIcon className="size-3" /> {d.lateDays} days late
                </Chip>
              ) : null}
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-3">
            Due {formatDate(d.dueDate, "medium")} · RRA e-Tax and RSSB ·{" "}
            {d.rows.length} employees · TIN {tin(d.company.tin)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 max-md:hidden">
          <Button
            variant="outline"
            onClick={download}
            disabled={!d.rows.length}
          >
            <DownloadIcon /> Download worksheet
          </Button>
          {canEdit &&
          !filed &&
          d.books.matches &&
          next?.label !== "Mark filed" ? (
            <Button variant="outline" onClick={() => setDialog("file")}>
              Mark filed
            </Button>
          ) : null}
          {next ? <NextButton next={next} /> : null}
        </div>
      </header>

      <Tabs value={q.tab} onValueChange={(v) => setQ({ tab: v as Tab })}>
        <TabsList
          variant="line"
          aria-label="Return sections"
          className="max-w-full overflow-x-auto"
        >
          <TabsTrigger value="employees">
            Employees ({d.rows.length})
          </TabsTrigger>
          <TabsTrigger value="rates">Rates &amp; bands</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
      </Tabs>

      <ApprovalBanner d={d} approverName={approverName} />
      {status === "paid" ? (
        <Banner tone="success">
          Paid {d.paye?.paidAt ? formatDate(d.paye.paidAt, "medium") : ""} ·
          filed ref {d.paye?.acknowledgement}
        </Banner>
      ) : filed ? (
        <Banner tone="info">
          Filed {d.paye?.filedAt ? formatDate(d.paye.filedAt, "medium") : ""} ·
          ref {d.paye?.acknowledgement} · payment still to make
        </Banner>
      ) : null}
      {d.missingRssb.length && status !== "paid" ? (
        <Banner
          tone="warning"
          action={
            canEdit ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => openEmp(d.missingRssb[0]!.userId)}
              >
                Add RSSB number
              </Button>
            ) : undefined
          }
        >
          {d.missingRssb.length === 1
            ? `1 employee has no RSSB number: ${d.missingRssb[0]!.name}. You can file, but RSSB will reject the line.`
            : `${d.missingRssb.length} employees have no RSSB number. You can file, but RSSB will reject those lines.`}
        </Banner>
      ) : null}

      {q.tab === "employees" ? (
        d.rows.length ? (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,22.5rem)]">
            <div className="min-w-0 max-lg:order-2">
              <PayrollTaxTable
                groups={groups}
                onRowClick={(r) =>
                  openEmp(d.rows.find((x) => x.id === r.id)!.userId)
                }
              />
            </div>
            <aside className="lg:sticky lg:top-20 max-lg:order-1">
              {summary}
            </aside>
          </div>
        ) : (
          <EmptyState
            icon={<FileTextIcon />}
            title={`No employees on the ${month} payroll`}
            description="Add payroll lines for this month to prepare the return."
          />
        )
      ) : q.tab === "rates" ? (
        <RatesTab d={d} />
      ) : q.tab === "payments" ? (
        <PaymentsTab d={d} />
      ) : (
        <Panel>
          {d.paye ? (
            <ActivityPanel
              entity={{ type: "tax-return", id: d.paye.id }}
              entityRef={d.paye.ref}
              title="Changes and comments"
            />
          ) : null}
        </Panel>
      )}

      {next || d.rows.length ? (
        <MobileActionBar className="md:hidden">
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="h-12"
              onClick={download}
              aria-label="Download worksheet"
            >
              <DownloadIcon />
            </Button>
            {next ? <NextButton next={next} className="h-12 flex-1" /> : null}
          </div>
        </MobileActionBar>
      ) : null}

      <SidePanel
        open={!!emp}
        onOpenChange={(o) => !o && closeEmp()}
        title={emp?.name ?? "Employee"}
        description={
          emp
            ? `${month} · ${d.groups.find((g) => g.departmentId === emp.departmentId)?.label ?? ""}`
            : undefined
        }
        fullPageOnMobile
      >
        {emp ? (
          <EmployeeDetail row={emp} rates={d.rates} canEdit={canEdit} />
        ) : null}
      </SidePanel>

      <PostPayrollDialog
        open={dialog === "post"}
        onOpenChange={(o) => setDialog(o ? "post" : undefined)}
        period={period}
        d={d}
        accounts={accounts}
      />
      <SendDialog
        open={dialog === "send"}
        onOpenChange={(o) => setDialog(o ? "send" : undefined)}
        period={period}
        d={d}
      />
      <FilePayeModal
        open={dialog === "file"}
        onOpenChange={(o) => setDialog(o ? "file" : undefined)}
        period={period}
        d={d}
      />
      <ConfirmDialog
        open={dialog === "pay"}
        onOpenChange={(o) => setDialog(o ? "pay" : undefined)}
        title={`Pay ${formatRWF(d.amount)} RWF?`}
        description={`PAYE ${formatRWF(d.payeAmount)} RWF to RRA and RSSB ${formatRWF(d.rssbAmount)} RWF, from ${accounts.find((a) => a.value === payFrom)?.label.split(" · ")[0] ?? "the account"}.${d.penaltyEstimate ? " The late penalty estimate isn't paid: RRA assesses it." : ""}`}
        confirmLabel="Pay now"
        onConfirm={async () => {
          try {
            const r = await payrollTaxApi.payPayeReturn(period, payFrom);
            notify.success(
              `Paid ${formatRWF(r.amount)} RWF to RRA and RSSB from ${r.account}`,
            );
            setDialog(undefined);
          } catch (e) {
            notify.error("Couldn't pay the return.", {
              description: errorText(e),
            });
          }
        }}
      />
    </div>
  );
}

function NextButton({
  next,
  className,
}: {
  next: { label: ReactNode; onClick?: () => void; disabled?: string };
  className?: string;
}) {
  if (next.disabled)
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className={cn("inline-flex", className)}>
            <Button disabled className="w-full">
              {next.label}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{next.disabled}</TooltipContent>
      </Tooltip>
    );
  return (
    <Button onClick={next.onClick} className={className}>
      {next.label}
    </Button>
  );
}

function StatusChip({
  status,
  ready,
  approval,
}: {
  status: Data["status"];
  ready: boolean;
  approval: Data["approval"]["state"];
}) {
  if (status === "paid")
    return (
      <Chip tone="success">
        <CircleCheckIcon className="size-3" /> Paid
      </Chip>
    );
  if (status === "filed") return <Chip tone="info">Filed · to pay</Chip>;
  if (approval === "pending")
    return <Chip tone="info">Waiting for approval</Chip>;
  return ready ? (
    <Chip tone="warning">Ready to file</Chip>
  ) : (
    <Chip tone="neutral">Draft</Chip>
  );
}

function ApprovalBanner({
  d,
  approverName,
}: {
  d: Data;
  approverName?: string;
}) {
  const a = d.approval;
  if (a.state === "none" || d.status === "paid") return null;
  if (a.state === "pending") {
    const at = a.steps.findIndex((s) => s.decision === "pending") + 1;
    return (
      <Banner tone="info">
        Payment sent for approval · waiting for {approverName} (step {at} of{" "}
        {a.steps.length})
      </Banner>
    );
  }
  if (a.state === "approved")
    return (
      <Banner tone="success">
        Payment approved by{" "}
        {a.steps.map((s) => d.approverNames[s.id]).join(" and ")} — ready to pay
        {d.status === "draft" ? " once filed" : ""}.
      </Banner>
    );
  const no = a.steps.find(
    (s) => s.decision === "rejected" || s.decision === "changes-requested",
  );
  return (
    <Banner tone="danger">
      {no ? d.approverNames[no.id] : "The approver"}{" "}
      {no?.decision === "rejected" ? "rejected" : "asked about"} the payment
      {no?.comment ? `: “${no.comment}”` : ""}. Fix it and send it again.
    </Banner>
  );
}

function RatesTab({ d }: { d: Data }) {
  const db = useDb();
  const r = d.rates;
  const bands = r.payeBands.map((b, i) => ({
    lower: i ? (r.payeBands[i - 1]!.upTo ?? 0) : 0,
    upper: b.upTo,
    rate: b.rate,
  }));
  const versions = [...db.taxRates].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel
        title="PAYE bands (monthly)"
        action={
          <Link
            href="/settings/taxes"
            className="text-sm text-brand-ink hover:underline"
          >
            Change in tax settings
          </Link>
        }
      >
        <TaxBandsEditor
          bands={bands}
          readOnly
          effectiveFrom={new Date(`${r.effectiveFrom}T12:00:00+02:00`)}
        />
      </Panel>
      <div className="flex flex-col gap-5">
        <Panel title="RSSB and CBHI">
          {r.toConfirm?.length ? (
            <Callout tone="warning" className="mb-3">
              {r.note ?? "Some rates still need to be confirmed with Finance."}
            </Callout>
          ) : null}
          <MetaList
            items={[
              {
                label: "Pension",
                value: `${pct(r.pensionEE)} employee + ${pct(r.pensionER)} employer`,
              },
              {
                label: "Maternity leave",
                value: `${pct(r.maternityEE)} employee + ${pct(r.maternityER)} employer`,
              },
              {
                label: "Occupational hazards",
                value: `${pct(r.hazardsER)} employer`,
              },
              { label: "CBHI", value: `${pct(r.cbhi)} of net pay, employee` },
              {
                label: "Late filing (estimate)",
                value: `${pct(r.latePenalty)} + ${pct(r.interestMonthly)} a month`,
              },
            ]}
          />
        </Panel>
        <Panel title="Versions">
          <RateVersionTable
            versions={versions.map((v, i) => ({
              id: v.id,
              effectiveFrom: v.effectiveFrom,
              effectiveTo: i > 0 ? versions[i - 1]!.effectiveFrom : undefined,
              summary: `Pension ${pct(v.pensionEE)} + ${pct(v.pensionER)} · ${v.payeBands.length} PAYE bands`,
              status:
                v.id === r.id
                  ? "current"
                  : v.effectiveFrom > today()
                    ? "scheduled"
                    : "past",
            }))}
          />
        </Panel>
      </div>
    </div>
  );
}

function PaymentsTab({ d }: { d: Data }) {
  if (!d.payments.length && !d.documents.length)
    return (
      <EmptyState
        icon={<WalletIcon />}
        title="No payments yet"
        description="Payments to RRA and RSSB appear here once made."
      />
    );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel title="Payments">
        {d.payments.length ? (
          <ul className="divide-y divide-divider">
            {d.payments.map((t) => (
              <li
                key={t.id}
                className="flex items-start justify-between gap-3 py-2.5 text-sm"
              >
                <span className="min-w-0">
                  <span className="block font-medium text-ink">
                    {t.counterparty}
                  </span>
                  <span className="block text-xs text-ink-4">
                    {formatDate(t.date)} · {t.ref} · ref {t.reference}
                  </span>
                </span>
                <Money
                  amount={t.amount}
                  unit
                  className="shrink-0 font-medium"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-3">Not paid yet.</p>
        )}
      </Panel>
      <Panel title="Documents">
        {d.documents.length ? (
          <ul className="divide-y divide-divider">
            {d.documents.map((doc) => (
              <li
                key={doc.id}
                className="flex items-center gap-2 py-2.5 text-sm"
              >
                <FileTextIcon className="size-4 shrink-0 text-ink-4" />
                <Link
                  href={`/documents?file=${doc.id}`}
                  className="min-w-0 flex-1 truncate text-brand-ink hover:underline"
                >
                  {doc.name}
                </Link>
                <span className="text-xs text-ink-4">
                  {formatDate(doc.uploadedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-3">No acknowledgement yet.</p>
        )}
      </Panel>
    </div>
  );
}

/** How one employee's PAYE is worked out, band by band, plus the RSSB lines and the RSSB number. */
function EmployeeDetail({
  row,
  rates,
  canEdit,
}: {
  row: PayeRow;
  rates: Data["rates"];
  canEdit: boolean;
}) {
  const [rssb, setRssb] = useState("");
  const [busy, setBusy] = useState(false);
  const bands = rates.payeBands.map((b, i) => {
    const floor = i ? (rates.payeBands[i - 1]!.upTo ?? 0) : 0;
    const top = b.upTo ?? Infinity;
    const part = Math.max(0, Math.min(row.gross, top) - floor);
    const out = {
      from: floor,
      to: b.upTo,
      rate: b.rate,
      part,
      tax: Math.round(part * b.rate),
    };
    return out;
  });
  const save = async () => {
    setBusy(true);
    try {
      await payrollTaxApi.updateEmployeeRssb(row.userId, rssb);
      notify.success(`RSSB number saved for ${row.name}`);
    } catch (e) {
      notify.error("Couldn't save the RSSB number.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-ink-3">Gross pay</span>
        <Money amount={row.gross} unit className="text-xl font-semibold" />
      </div>
      <section
        aria-label="PAYE by band"
        className="rounded-[12px] border border-line"
      >
        <h3 className="border-b border-line px-3 py-2 text-[11px] font-semibold tracking-wide text-ink-4 uppercase">
          PAYE by band
        </h3>
        <ul className="divide-y divide-divider px-3">
          {bands.map((b, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-3 py-2 text-sm"
            >
              <span className="text-ink-2">
                {formatRWF(b.from)}–{b.to === null ? "above" : formatRWF(b.to)}{" "}
                at {pct(b.rate)}
                <span className="block text-xs text-ink-4">
                  on {formatRWF(b.part)}
                </span>
              </span>
              <Money amount={b.tax} className="tabular-nums" />
            </li>
          ))}
          <li className="flex justify-between py-2 text-sm font-semibold">
            <span>PAYE</span>
            <Money amount={row.paye} />
          </li>
        </ul>
      </section>
      <div className="flex flex-col">
        <SummaryLine label="Pension (employee)" amount={row.pensionEE} />
        <SummaryLine label="Maternity (employee)" amount={row.maternityEE} />
        <SummaryLine
          label="CBHI"
          sub={`${pct(rates.cbhi)} of ${formatRWF(row.gross - row.paye - row.pensionEE - row.maternityEE)}`}
          amount={row.cbhi}
        />
        <SummaryLine
          label="Net pay"
          amount={row.net}
          className="border-t border-line pt-2 font-semibold"
        />
        <SummaryLine
          label="Employer cost on top"
          sub="Pension, maternity, hazards"
          amount={row.pensionER + row.maternityER + row.hazardsER}
        />
      </div>
      {row.rssbNumber ? (
        <MetaList
          items={[
            {
              label: "RSSB number",
              value: <span className="font-mono">{row.rssbNumber}</span>,
            },
          ]}
        />
      ) : canEdit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="flex flex-col gap-3 rounded-[12px] border border-warning/30 bg-warning-tint/40 p-3"
        >
          <p className="flex items-center gap-1.5 text-sm text-warning">
            <AlertTriangleIcon className="size-4" /> No RSSB number — RSSB will
            reject this line.
          </p>
          <FormField label="RSSB number" htmlFor="rssb-no">
            <Input
              id="rssb-no"
              value={rssb}
              onChange={(e) => setRssb(e.target.value)}
              placeholder="RS001234567"
              autoComplete="off"
            />
          </FormField>
          <Button
            type="submit"
            disabled={busy || !rssb.trim()}
            className="self-start"
          >
            {busy ? "Saving…" : "Save RSSB number"}
          </Button>
        </form>
      ) : (
        <Callout tone="warning">No RSSB number yet.</Callout>
      )}
    </div>
  );
}

function PostPayrollDialog({
  open,
  onOpenChange,
  period,
  d,
  accounts,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  period: string;
  d: Data;
  accounts: { value: string; label: string }[];
}) {
  const [acc, setAcc] = useState("acc-bk-main");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Post ${monthName(period)} payroll`}
      description={`Books ${formatRWF(d.totals.gross)} RWF salaries by department and ${formatRWF(d.totals.paye + d.totals.rssbEmployee)} RWF withheld for RRA and RSSB. Net pay ${formatRWF(d.totals.net)} RWF.`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await payrollTaxApi.postPayroll(period, acc);
                notify.success(
                  `${monthName(period)} payroll posted · ${formatRWF(d.totals.gross)} RWF`,
                );
                onOpenChange(false);
              } catch (e) {
                notify.error("Couldn't post the payroll.", {
                  description: errorText(e),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Posting…" : "Post payroll"}
          </Button>
        </>
      }
    >
      <FormField label="Salaries paid from">
        <SimpleSelect
          value={acc}
          onChange={setAcc}
          options={accounts}
          aria-label="Salaries paid from"
        />
      </FormField>
    </Modal>
  );
}

function SendDialog({
  open,
  onOpenChange,
  period,
  d,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  period: string;
  d: Data;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Send the payment for approval"
      description={`${formatRWF(d.amount)} RWF to RRA and RSSB for ${monthName(period)}. Above your limit, so a finance manager${d.amount > 5_000_000 ? " and the CEO" : ""} approve it first.`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await payrollTaxApi.sendPayeForApproval(period, note);
                notify.success(`Sent to ${r.approver} for approval`);
                onOpenChange(false);
              } catch (e) {
                notify.error("Couldn't send for approval.", {
                  description: errorText(e),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            <SendIcon /> {busy ? "Sending…" : "Send for approval"}
          </Button>
        </>
      }
    >
      <FormField label="Note for the approver (optional)" htmlFor="send-note">
        <Textarea
          id="send-note"
          rows={3}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Includes Fabrice's first month"
        />
      </FormField>
    </Modal>
  );
}

function FilePayeModal({
  open,
  onOpenChange,
  period,
  d,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  period: string;
  d: Data;
}) {
  const [f, setF] = useState<PayeFileInput>({
    reference: "",
    filedAt: today(),
    ackFile: "",
  });
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = payeFileErrors(f);
  const err = (k: keyof PayeFileInput) => (shown ? errors[k] : undefined);
  const submit = async () => {
    setShown(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      const r = await payrollTaxApi.markPayeFiled(period, f);
      notify.success(
        `PAYE & RSSB ${monthName(period).replace(/^(\w{3})\w*/, "$1")} marked filed · ref ${r.reference}`,
      );
      onOpenChange(false);
    } catch (e) {
      notify.error("Couldn't mark it filed.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Mark PAYE & RSSB ${monthName(period)} filed`}
      description={`PAYE ${formatRWF(d.totals.paye)} RWF and RSSB ${formatRWF(d.totals.rssbTotal)} RWF are frozen once filed.`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Saving…" : "Mark filed"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="RRA reference"
            htmlFor="paye-ref"
            required
            error={err("reference")}
          >
            <Input
              id="paye-ref"
              value={f.reference}
              placeholder={`RRA-PAYE-${period.replace("-", "")}-00000`}
              onChange={(e) => setF({ ...f, reference: e.target.value })}
            />
          </FormField>
          <FormField label="Filed on" required error={err("filedAt")}>
            <IsoDatePicker
              value={f.filedAt}
              onChange={(v) => setF({ ...f, filedAt: v })}
            />
          </FormField>
        </div>
        <FormField
          label="Acknowledgement"
          required
          error={err("ackFile")}
          helper={f.ackFile || undefined}
        >
          <UploadDropzone
            compact
            multiple={false}
            accept="application/pdf,image/*"
            maxSize={20 * 1024 * 1024}
            hint="PDF or photo, up to 20 MB"
            onFiles={(fs) => fs[0] && setF({ ...f, ackFile: fs[0].name })}
            onReject={() =>
              notify.error("Upload failed — file larger than 20 MB")
            }
          />
        </FormField>
      </div>
    </Modal>
  );
}

function PayeSkeleton() {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Loading PAYE return"
    >
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="h-9 w-80" />
      <div className="grid gap-5 lg:grid-cols-[1fr_22.5rem]">
        <LinesSkeleton rows={14} />
        <LinesSkeleton rows={7} />
      </div>
    </div>
  );
}
