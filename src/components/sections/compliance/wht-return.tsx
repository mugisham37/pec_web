"use client";

/**
 * S61-b withholding tax return: supplier payments of the month with 15% withheld, the total to
 * RRA and the certificates owed to suppliers. Filing and paying reuse the S48 modals.
 */

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CircleCheckIcon,
  ClockIcon,
  DownloadIcon,
  FileBadgeIcon,
  FileTextIcon,
  ReceiptIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useCan } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { MobileActionBar } from "@/components/blocks/mobile";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { TaxDueSummary } from "@/components/blocks/tax";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner } from "@/components/ui/feedback";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { payrollTaxApi, useQuery } from "@/data/api";
import { today } from "@/data/clock";
import { latePenaltyEstimate } from "@/domain/payroll";
import type { WhtLine } from "@/data/selectors/payroll-tax";
import { csvFileName, downloadCsv, toCsv } from "@/lib/csv";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { MarkFiledModal, PayReturnModal } from "./tax-parts";
import { monthName } from "./paye-return";

const col = createColumnHelper<typeof dataTableFeatures, WhtLine>();
const tin = (t: string) => t.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");

export function WhtReturnPage({ period }: { period: string }) {
  const data = useQuery(() => payrollTaxApi.getWhtReturn(period), [period]);
  const canEdit = useCan("taxes", "edit");
  const [filing, setFiling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [issuing, setIssuing] = useState<string>();
  const d = data.data;
  if (data.error && !d)
    return (
      <ErrorState
        size="page"
        title={
          data.error.message.includes("wasn't found")
            ? `There's no WHT return for ${monthName(period)}`
            : "Couldn't load the WHT return"
        }
        description={errorText(data.error)}
        onRetry={data.retry}
      />
    );
  if (!d)
    return (
      <div
        className="flex flex-col gap-6"
        aria-busy="true"
        aria-label="Loading WHT return"
      >
        <Skeleton className="h-16 w-2/3" />
        <LinesSkeleton rows={10} />
      </div>
    );

  const r = d.taxReturn;
  const month = monthName(period);
  const late = r.status !== "paid" && r.dueDate < today();
  const lateDays = late
    ? Math.round((Date.parse(today()) - Date.parse(r.dueDate)) / 86_400_000)
    : 0;
  const penalty =
    r.status === "draft" && late
      ? latePenaltyEstimate(d.amount, r.dueDate, today())
      : 0;

  const issue = async (l: WhtLine) => {
    setIssuing(l.id);
    try {
      const res = await payrollTaxApi.issueWhtCertificate(l.id);
      notify.success(
        res.existing
          ? `Certificate for ${l.supplier} already issued`
          : `WHT certificate issued to ${l.supplier}`,
      );
    } catch (e) {
      notify.error("Couldn't issue the certificate.", {
        description: errorText(e),
      });
    } finally {
      setIssuing(undefined);
    }
  };
  const certCell = (l: WhtLine) =>
    l.certificateId ? (
      <Button size="sm" variant="ghost" asChild>
        <Link href={`/documents?file=${l.certificateId}`}>
          <FileBadgeIcon /> Certificate
        </Link>
      </Button>
    ) : !l.tin ? (
      <span className="text-xs text-warning">Needs TIN</span>
    ) : canEdit ? (
      <Button
        size="sm"
        variant="outline"
        disabled={issuing === l.id}
        onClick={() => issue(l)}
      >
        {issuing === l.id ? "Issuing…" : "Issue"}
      </Button>
    ) : (
      <span className="text-ink-5">—</span>
    );
  const columns = col.columns([
    col.accessor("supplier", {
      header: "Supplier",
      cell: (c) => (
        <span className="flex flex-col">
          <span className="font-medium text-ink">{c.getValue()}</span>
          {c.row.original.tin ? (
            <span className="text-xs text-ink-4 tabular-nums">
              TIN {tin(c.row.original.tin)}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-xs text-warning">
              <AlertTriangleIcon aria-hidden className="size-3" /> No TIN
            </span>
          )}
        </span>
      ),
    }),
    col.accessor("billRef", {
      header: "Bill",
      cell: (c) => (
        <Link
          href={`/finance/bills?status=all&bill=${c.getValue()}`}
          className="font-mono text-[13px] text-brand-ink hover:underline"
        >
          {c.getValue()}
        </Link>
      ),
      meta: { hideBelow: "lg" },
    }),
    col.accessor("paidAt", {
      header: "Paid",
      cell: (c) => formatDate(c.getValue()),
      meta: { hideBelow: "lg" },
    }),
    col.accessor("gross", {
      header: "Amount",
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true },
    }),
    col.accessor("withheld", {
      header: "WHT 15%",
      cell: (c) => (
        <span className="font-medium">{formatRWF(c.getValue())}</span>
      ),
      meta: { numeric: true },
    }),
    col.display({
      id: "cert",
      header: "Certificate",
      cell: (c) => certCell(c.row.original),
    }),
  ]);
  const download = () => {
    downloadCsv(
      csvFileName(`WHT worksheet ${period}`),
      toCsv(d.lines, [
        { header: "Supplier", value: (l) => l.supplier },
        { header: "TIN", value: (l) => l.tin ?? "" },
        { header: "Bill", value: (l) => l.billRef },
        { header: "Supplier invoice", value: (l) => l.invoiceRef ?? "" },
        { header: "Paid on", value: (l) => l.paidAt },
        { header: "Amount", value: (l) => l.gross },
        { header: "Rate", value: (l) => `${Math.round(l.rate * 100)}%` },
        { header: "Withheld", value: (l) => l.withheld },
      ]),
    );
    notify.success(`WHT worksheet ${month} downloaded`);
  };
  const next =
    !canEdit || r.status === "paid" ? undefined : r.status === "draft" ? (
      <Button
        onClick={() => setFiling(true)}
        className="max-md:h-12 max-md:flex-1"
      >
        Mark filed
      </Button>
    ) : (
      <Button
        onClick={() => setPaying(true)}
        className="max-md:h-12 max-md:flex-1"
      >
        <ReceiptIcon /> Pay {formatRWF(d.amount)} RWF
      </Button>
    );

  return (
    <div className="flex flex-col gap-5 max-md:pb-24 md:gap-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <Link
            href="/taxes?type=wht"
            className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Back to taxes
          </Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-[clamp(1.5rem,4.2vw,1.875rem)] leading-tight font-semibold">
              Withholding tax · {month}
            </h1>
            <span className="flex flex-wrap gap-1.5">
              {r.status === "paid" ? (
                <Chip tone="success">
                  <CircleCheckIcon className="size-3" /> Paid
                </Chip>
              ) : r.status === "filed" ? (
                <Chip tone="info">Filed · to pay</Chip>
              ) : (
                <Chip tone="neutral">Draft</Chip>
              )}
              {lateDays > 0 ? (
                <Chip tone="danger">
                  <ClockIcon className="size-3" /> {lateDays} days late
                </Chip>
              ) : null}
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-3">
            Due {formatDate(r.dueDate, "medium")} · 15% withheld on service
            payments · TIN {tin(d.company.tin)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 max-md:hidden">
          <Button
            variant="outline"
            onClick={download}
            disabled={!d.lines.length}
          >
            <DownloadIcon /> Download worksheet
          </Button>
          {next}
        </div>
      </header>
      {r.status !== "draft" ? (
        <Banner tone={r.status === "paid" ? "success" : "info"}>
          Filed {r.filedAt ? formatDate(r.filedAt, "medium") : ""} · ref{" "}
          {r.acknowledgement}
          {r.status === "paid" && r.paidAt
            ? ` · paid ${formatDate(r.paidAt, "medium")}`
            : " · payment still to make"}
        </Banner>
      ) : null}
      {d.missingTin.length ? (
        <Banner tone="warning">
          {[...new Set(d.missingTin.map((l) => l.supplier))].join(", ")}{" "}
          {d.missingTin.length === 1 ? "has" : "have"} no TIN — the WHT
          certificate can&apos;t be issued until you add it to the supplier.
        </Banner>
      ) : null}
      {d.lines.length ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,22.5rem)]">
          <div className="min-w-0 max-lg:order-2">
            <DataTable
              data={d.lines}
              columns={columns}
              getRowId={(l) => l.id}
              groupBy={(l) => `${Math.round(l.rate * 100)}% · services`}
              caption={`WHT lines ${month}`}
              mobileCard={(l) => (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">
                        {l.supplier}
                      </span>
                      <span className="block text-xs text-ink-4">
                        {l.billRef} · paid {formatDate(l.paidAt)}
                      </span>
                    </span>
                    <span className="text-right">
                      <Money
                        amount={l.withheld}
                        unit
                        className="block font-medium"
                      />
                      <span className="text-xs text-ink-4">
                        of {formatRWF(l.gross)}
                      </span>
                    </span>
                  </div>
                  <div className="flex justify-end">{certCell(l)}</div>
                </div>
              )}
            />
          </div>
          <aside className="flex flex-col gap-5 lg:sticky lg:top-20 max-lg:order-1">
            <TaxDueSummary
              title={r.status === "paid" ? "What you paid" : "What you'll pay"}
              lines={[
                {
                  id: "wht",
                  label: "WHT to RRA",
                  sub: `${d.lines.length} payments · ${formatRWF(d.gross)} RWF`,
                  amount: d.amount,
                },
                ...(penalty
                  ? [
                      {
                        id: "penalty",
                        label: "Late penalty",
                        sub: `${lateDays} days after the deadline`,
                        amount: penalty,
                        estimate: true,
                        hint: "RRA assesses the real amount after filing; it isn't paid here.",
                      },
                    ]
                  : []),
              ]}
              totalLabel={r.status === "paid" ? "Total paid" : "Total due"}
            />
            <Panel title="Certificates">
              {d.certificates.length ? (
                <ul className="divide-y divide-divider">
                  {d.certificates.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center gap-2 py-2 text-sm"
                    >
                      <FileTextIcon className="size-4 shrink-0 text-ink-4" />
                      <Link
                        href={`/documents?file=${c.id}`}
                        className="min-w-0 flex-1 truncate text-brand-ink hover:underline"
                      >
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-3">
                  None issued yet. Suppliers need one per payment to claim the
                  tax back.
                </p>
              )}
            </Panel>
          </aside>
        </div>
      ) : (
        <EmptyState
          icon={<ReceiptIcon />}
          title={`Nothing withheld in ${month}`}
          description="File a nil return on the RRA portal, then mark it filed here."
        />
      )}
      {next || d.lines.length ? (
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
            {next}
          </div>
        </MobileActionBar>
      ) : null}
      <MarkFiledModal taxReturn={r} open={filing} onOpenChange={setFiling} />
      <PayReturnModal taxReturn={r} open={paying} onOpenChange={setPaying} />
    </div>
  );
}
