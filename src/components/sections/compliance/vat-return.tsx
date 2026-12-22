"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ArrowLeftIcon,
  BookLockIcon,
  ChevronRightIcon,
  DownloadIcon,
  HistoryIcon,
  LockIcon,
  ReceiptIcon,
  SendIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import {
  GroupedMoneyTable,
  type MoneyLine,
} from "@/components/blocks/grouped-money-table";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { VerticalPath, type Step } from "@/components/blocks/timeline";
import { useCan } from "@/components/auth/session";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ActivityPanel } from "@/components/sections/shared/activity";
import {
  EquationStrip,
  ReadinessChecklist,
  type ReadinessCheck,
} from "@/components/sections/shared/checklists";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { StatTile } from "@/components/ui/rows";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { complianceApi, useQuery } from "@/data/api";
import { daysBetween, today } from "@/data/clock";
import {
  taxPeriodLabel,
  type VatDoc,
  type VatLine,
} from "@/data/selectors/compliance";
import { change } from "@/data/selectors/home";
import { csvFileName, downloadCsv, toCsv } from "@/lib/csv";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatDelta, formatRWF } from "@/lib/format";
import { parseAsString, usePanelParam, useQueryStates } from "@/lib/url-state";
import { MarkFiledModal, PayReturnModal } from "./tax-parts";

const MONTH_LONG = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthName = (p: string) =>
  MONTH_LONG.format(new Date(`${p}-15T12:00:00Z`));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const docCol = createColumnHelper<typeof dataTableFeatures, VatDoc>();

/** S49 VAT return for one month: equation, worksheet with drill-down, readiness, compare, how to file. */
export function VatReturnPage({ period }: { period: string }) {
  const data = useQuery(() => complianceApi.getVatReturn(period), [period]);
  const [lineId, openLine, closeLine] = usePanelParam("line");
  const [q, setQ] = useQueryStates({
    panel: { ...parseAsString, default: "", history: "push" as const },
  });
  const canEdit = useCan("taxes", "edit");
  const [filing, setFiling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [readyAsk, setReadyAsk] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const d = data.data;
  const month = monthName(period);
  if (data.error && !d)
    return (
      <ErrorState
        title={
          data.error.message.includes("wasn't found")
            ? `There's no VAT return for ${taxPeriodLabel(period)}`
            : "Couldn't load the VAT return"
        }
        description={errorText(data.error)}
        onRetry={data.retry}
      />
    );
  if (!d) return <VatSkeleton />;

  const r = d.taxReturn;
  const s = d.sheet;
  const t = today();
  const days = daysBetween(t, r.dueDate);
  const shortMonth = taxPeriodLabel(period).slice(0, 3);
  const isDraft = r.status === "draft";
  const line =
    [...s.output, ...s.input].find((l) => l.id === lineId) ??
    (lineId === "excluded"
      ? {
          id: "excluded",
          label: "Receipts without EBM (not claimable)",
          base: 0,
          vat: s.totals.excludedVat,
          rate: "18%" as const,
          docs: s.excluded,
          noun: "receipt",
        }
      : undefined);
  const docsCell = (l: VatLine) => (
    <button
      type="button"
      onClick={() => openLine(l.id)}
      className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] text-brand-ink hover:underline"
    >
      {plural(l.docs.length, l.noun)} <ChevronRightIcon className="size-3.5" />
    </button>
  );
  const rateChip = (l: VatLine) =>
    l.rate === "Exempt" ? (
      <Tooltip>
        <TooltipTrigger asChild>
          <Chip tone="neutral" className="ml-2 align-middle">
            Exempt
          </Chip>
        </TooltipTrigger>
        <TooltipContent>{l.id === "residential-rent" ? "Residential rent is VAT-exempt" : "No VAT charged on these bills"}</TooltipContent>
      </Tooltip>
    ) : (
      <span className="ml-2 text-xs text-ink-4">18%</span>
    );
  const asLine = (l: VatLine): MoneyLine => ({
    kind: "line",
    id: l.id,
    label: (
      <span>
        {l.label}
        {rateChip(l)}
      </span>
    ),
    values: { base: l.base, vat: l.rate === "Exempt" ? null : l.vat },
    trailing: docsCell(l),
  });
  const lines: MoneyLine[] = [
    { kind: "section", label: "A. Output VAT (sales)" },
    ...s.output.map(asLine),
    {
      kind: "subtotal",
      id: "out",
      label: "Subtotal output",
      values: { base: s.totals.outputBase, vat: s.totals.output },
    },
    { kind: "section", label: "B. Input VAT (purchases)" },
    ...s.input.map(asLine),
    ...(s.excluded.length
      ? [
          {
            kind: "line" as const,
            id: "excluded",
            tone: "warning" as const,
            label: (
              <span>
                Not claimable – {plural(s.excluded.length, "receipt")} without
                EBM{" "}
                <span className="text-ink-4">
                  (VAT {formatRWF(s.totals.excludedVat)}, already left out)
                </span>
              </span>
            ),
            values: { base: null, vat: null },
            trailing: (
              <button
                type="button"
                onClick={() => openLine("excluded")}
                className="text-[13px] text-brand-ink hover:underline"
              >
                Review ›
              </button>
            ),
          },
        ]
      : []),
    {
      kind: "subtotal",
      id: "in",
      label: "Subtotal input claimable",
      values: { base: s.totals.inputBase, vat: s.totals.input },
    },
    {
      kind: "result",
      id: "payable",
      label:
        s.totals.payable < 0
          ? "C. VAT credit (carried forward)"
          : "C. VAT payable",
      values: { base: null, vat: Math.abs(s.totals.payable) },
    },
  ];
  const checks: ReadinessCheck[] = [
    {
      id: "ebm",
      state: d.invoicesWithoutEbm ? "warn" : "ok",
      label: d.invoicesWithoutEbm
        ? `${plural(d.invoicesWithoutEbm, "invoice")} issued without an EBM number`
        : `All ${shortMonth} sales invoices have EBM numbers (${d.invoices})`,
      fix: d.invoicesWithoutEbm
        ? { label: "Open invoices", href: "/finance/invoices" }
        : undefined,
    },
    {
      id: "bank",
      state: d.reconciled ? "ok" : "warn",
      label: d.reconciled
        ? `Bank reconciled for ${shortMonth}`
        : `Bank not reconciled for ${shortMonth} yet`,
      fix: d.reconciled
        ? undefined
        : { label: "Go to reconciliation", href: "/finance/reconciliation" },
    },
    {
      id: "lock",
      state: d.locked ? "ok" : "warn",
      label: d.locked
        ? `${month} is locked`
        : `${month} not locked yet — numbers may still change`,
      fix: d.locked
        ? undefined
        : { label: "Go to month-end close", href: `/finance/close/${period}` },
    },
    {
      id: "receipts",
      state: s.excluded.length ? "warn" : "ok",
      label: s.excluded.length
        ? `${plural(s.excluded.length, "receipt")} without EBM excluded (${formatRWF(s.totals.excludedVat)} VAT)`
        : "No receipts without EBM",
      fix:
        s.excluded.length && canEdit && isDraft
          ? {
              label: "Ask suppliers for EBM receipts",
              onClick: () => setAsking(true),
            }
          : undefined,
    },
    {
      id: "credit",
      state: "ok",
      label: s.output.some((l) => l.id === "refunds")
        ? `Refunds included as credit notes (${s.output.find((l) => l.id === "refunds")!.docs.length})`
        : "No credit notes pending",
    },
  ];
  const stage =
    r.status === "paid"
      ? 4
      : r.status === "filed"
        ? 3
        : r.readyAt
          ? 2
          : d.locked
            ? 1
            : 0;
  const steps: Step[] = [
    `Lock ${monthName(period).split(" ")[0]}`,
    "Mark ready",
    "File on RRA portal",
    "Upload acknowledgement & pay",
  ].map((label, i) => ({
    label,
    state: i < stage ? "done" : i === stage ? "current" : "upcoming",
  }));
  const next = !isDraft ? (
    r.status === "filed" && canEdit ? (
      <Button className="w-full" onClick={() => setPaying(true)}>
        <ReceiptIcon /> Record payment
      </Button>
    ) : null
  ) : !d.locked ? (
    <Button className="w-full" asChild>
      <Link href={`/finance/close/${period}`}>
        <LockIcon /> Go to month-end close
      </Link>
    </Button>
  ) : !r.readyAt && canEdit ? (
    <Button className="w-full" onClick={() => setReadyAsk(true)}>
      Mark ready to file
    </Button>
  ) : canEdit ? (
    <Button className="w-full" onClick={() => setFiling(true)}>
      Record as filed…
    </Button>
  ) : null;
  const download = () => {
    try {
      const rows = [
        ...s.output.map((l) => ({ section: "Output", ...l })),
        ...s.input.map((l) => ({ section: "Input", ...l })),
      ];
      downloadCsv(
        csvFileName(`VAT worksheet ${taxPeriodLabel(period)}`),
        toCsv(rows, [
          { header: "Section", value: (x) => x.section },
          { header: "Line", value: (x) => x.label },
          { header: "Base excl. VAT", value: (x) => x.base },
          { header: "Rate", value: (x) => x.rate },
          { header: "VAT", value: (x) => x.vat },
          { header: "Documents", value: (x) => x.docs.length },
        ]),
      );
      notify.success(`VAT worksheet ${taxPeriodLabel(period)} downloaded`);
    } catch {
      notify.error("Worksheet download failed", {
        description: "Try again in a moment.",
      });
    }
  };
  const markReady = async () => {
    setBusy(true);
    try {
      await complianceApi.markVatReady(r.id);
      notify.success(`VAT ${month} marked ready`);
      setReadyAsk(false);
    } catch (e) {
      notify.error("Couldn't mark it ready.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const prev = d.previous.totals;
  const cmp = (label: string, now: number, before: number) => {
    const c = change(now, before);
    return (
      <StatTile
        label={label}
        value={formatRWF(now)}
        sub={
          <span className="flex flex-wrap items-center gap-1.5">
            vs {formatRWF(before)}{" "}
            {c !== undefined ? (
              <Chip tone={c > 0 ? "warning" : "success"}>
                {formatDelta(c, 1)}
              </Chip>
            ) : null}
          </span>
        }
        className="[&>div:nth-child(2)]:text-lg"
      />
    );
  };

  return (
    <div className="flex flex-col gap-5 md:gap-6 max-md:pb-20">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <Link
            href="/taxes"
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Back to taxes
          </Link>
          <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
            VAT return · {month}
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            Due {formatDate(r.dueDate, "long").replace(/^(\w{3})\w*/, "$1")} ·{" "}
            {r.status === "paid" ? (
              "paid"
            ) : days < 0 ? (
              <span className="font-medium text-danger">
                {days * -1} days late
              </span>
            ) : (
              `${days} days left`
            )}{" "}
            · TIN {d.company.tin.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}
          </p>
        </div>
        <div className="flex flex-col gap-2 lg:items-end">
          <div className="flex flex-wrap gap-2">
            <Chip
              tone={
                r.status === "paid"
                  ? "success"
                  : r.status === "filed"
                    ? "info"
                    : "neutral"
              }
            >
              {r.status === "paid"
                ? "Paid"
                : r.status === "filed"
                  ? "Filed"
                  : r.readyAt
                    ? "Ready to file"
                    : "Draft"}
            </Chip>
            <Chip tone={d.locked ? "success" : "warning"}>
              <BookLockIcon className="size-3" /> Books:{" "}
              {d.locked
                ? `${shortMonth} locked`
                : d.closeStatus === "in-review"
                  ? `${shortMonth} in review`
                  : `${shortMonth} open`}
            </Chip>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={download}>
              <DownloadIcon /> Download worksheet
            </Button>
            <Button
              variant="outline"
              onClick={() => setQ({ panel: "history" })}
            >
              <HistoryIcon /> History
            </Button>
          </div>
        </div>
      </header>
      {isDraft && !d.locked ? (
        <Banner tone="warning">
          {month} isn&apos;t locked — numbers may still change as sales and
          bills are recorded.
        </Banner>
      ) : null}
      {r.status !== "draft" ? (
        <Banner tone="success">
          Filed {r.filedAt ? formatDate(r.filedAt, "medium") : ""} · ref{" "}
          {r.acknowledgement}
          {r.status === "paid" && r.paidAt
            ? ` · paid ${formatDate(r.paidAt, "medium")}`
            : " · payment still to record"}
          {r.note ? ` · note: ${r.note}` : ""}
        </Banner>
      ) : null}
      <EquationStrip
        left={{ label: "Output VAT", amount: s.totals.output }}
        right={{ label: "Input VAT claimable", amount: s.totals.input }}
        result={{
          label:
            s.totals.payable < 0
              ? "VAT credit — carried forward"
              : "VAT payable",
          amount: Math.abs(s.totals.payable),
        }}
        note={
          r.status === "draft" ? (
            <Chip tone="brand">to RRA by {formatDate(r.dueDate)}</Chip>
          ) : undefined
        }
      />
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          {s.output.length === 0 && s.input.length === 0 ? (
            <Panel title="VAT worksheet">
              <EmptyState
                icon={<ReceiptIcon />}
                title="No VAT-able sales this month"
                description="File a nil return on the RRA portal, then record it here."
              />
            </Panel>
          ) : (
            <GroupedMoneyTable
              columns={[
                { key: "base", label: "Excl. VAT" },
                { key: "vat", label: "VAT", emphasis: true },
              ]}
              lines={lines}
              trailingLabel="Documents"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-4">
          <ReadinessChecklist title="Ready to file?" checks={checks} />
          <Panel
            title={`Compared with ${monthName(d.previous.period).split(" ")[0]}`}
          >
            <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
              {cmp("Output VAT", s.totals.output, prev.output)}
              {cmp("Input VAT", s.totals.input, prev.input)}
              {cmp("VAT payable", s.totals.payable, prev.payable)}
            </div>
          </Panel>
          <Panel title="How to file">
            <VerticalPath steps={steps} />
            <p className="mt-3 text-xs text-ink-4">
              PEC prepares the figures; filing happens on the RRA portal.
            </p>
            <div className="mt-4 flex flex-col gap-2 max-md:hidden">
              {next}
              {isDraft && canEdit && (!d.locked || !r.readyAt) ? (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setFiling(true)}
                >
                  Record as filed…
                </Button>
              ) : null}
            </div>
          </Panel>
        </div>
      </div>
      {next ? (
        <div className="fixed inset-x-0 bottom-(--bottom-nav) z-30 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          {next}
        </div>
      ) : null}

      <SidePanel
        open={!!line}
        onOpenChange={(o) => !o && closeLine()}
        size="lg"
        fullPageOnMobile
        title={line?.label ?? "Documents"}
        description={
          line
            ? `${plural(line.docs.length, line.noun)} · VAT ${formatRWF(line.vat)} RWF`
            : undefined
        }
      >
        {line ? <DocsTable docs={line.docs} /> : null}
      </SidePanel>
      <SidePanel
        open={q.panel === "history"}
        onOpenChange={(o) => !o && setQ({ panel: "" })}
        title={`History · VAT ${taxPeriodLabel(period)}`}
      >
        <ActivityPanel
          entity={{ type: "tax-return", id: r.id }}
          entityRef={r.ref}
          title="Changes and comments"
        />
      </SidePanel>
      <MarkFiledModal taxReturn={r} open={filing} onOpenChange={setFiling} />
      <PayReturnModal taxReturn={r} open={paying} onOpenChange={setPaying} />
      <ConfirmDialog
        open={readyAsk}
        onOpenChange={setReadyAsk}
        title={`Mark VAT ${month} ready to file?`}
        description={`The worksheet is frozen at ${formatRWF(s.totals.payable)} RWF payable. File it on the RRA portal next.`}
        confirmLabel="Mark ready"
        loading={busy}
        onConfirm={markReady}
      />
      <AskSuppliersModal
        open={asking}
        onOpenChange={setAsking}
        vendors={[...new Set(s.excluded.map((x) => x.label))]}
      />
    </div>
  );
}

function DocsTable({ docs }: { docs: VatDoc[] }) {
  const columns = docCol.columns([
    docCol.accessor("ref", {
      header: "Document",
      cell: (c) =>
        c.row.original.href ? (
          <Link
            href={c.row.original.href}
            className="font-mono text-[13px] text-brand-ink hover:underline"
          >
            {c.getValue()}
          </Link>
        ) : (
          <span className="font-mono text-[13px]">{c.getValue()}</span>
        ),
    }),
    docCol.accessor("label", { header: "Party", meta: { hideBelow: "md" } }),
    docCol.accessor("base", {
      header: "Excl. VAT",
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true },
    }),
    docCol.accessor("vat", {
      header: "VAT",
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true },
    }),
  ]);
  return (
    <DataTable
      data={docs}
      columns={columns}
      getRowId={(x) => x.id}
      pageSize={25}
      empty={<EmptyState icon={<ReceiptIcon />} title="No documents" />}
      mobileCard={(x) => (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {x.href ? (
              <Link
                href={x.href}
                className="font-mono text-[13px] text-brand-ink"
              >
                {x.ref}
              </Link>
            ) : (
              <span className="font-mono text-[13px]">{x.ref}</span>
            )}
            <p className="truncate text-xs text-ink-4">{x.label}</p>
          </div>
          <div className="text-right text-sm tabular-nums">
            {formatRWF(x.vat)}
            <p className="text-xs text-ink-4">of {formatRWF(x.base)}</p>
          </div>
        </div>
      )}
    />
  );
}

function AskSuppliersModal({
  open,
  onOpenChange,
  vendors,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  vendors: string[];
}) {
  const [msg, setMsg] = useState(
    "Hello, PEC Ltd (TIN 108 220 331) needs an EBM receipt for our recent purchase so we can claim the VAT. Please send it by reply. Thank you.",
  );
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const n = await complianceApi.askSuppliersForEbm(vendors, msg);
      notify.info(`Requests sent to ${plural(n, "supplier")}`);
      onOpenChange(false);
    } catch (e) {
      notify.error("Couldn't send — check the suppliers' phone numbers.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Ask suppliers for EBM receipts"
      description={vendors.join(" · ")}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={send} disabled={busy || !msg.trim()}>
            <SendIcon />{" "}
            {busy
              ? "Sending…"
              : `Send to ${plural(vendors.length, "supplier")}`}
          </Button>
        </>
      }
    >
      <FormField
        label="Message (SMS and email)"
        htmlFor="ebm-msg"
        aside={`${msg.length}/320`}
      >
        <Textarea
          id="ebm-msg"
          rows={4}
          maxLength={320}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
        />
      </FormField>
    </Modal>
  );
}

function VatSkeleton() {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Loading VAT return"
    >
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <LinesSkeleton rows={15} />
        </div>
        <div className="xl:col-span-4">
          <LinesSkeleton rows={6} />
        </div>
      </div>
    </div>
  );
}
