"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  CalendarClockIcon,
  CalculatorIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  FileTextIcon,
  LandmarkIcon,
  PlusIcon,
  ReceiptIcon,
  SettingsIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal } from "@/components/blocks/overlays";
import { EmptyState } from "@/components/blocks/states";
import { useCan } from "@/components/auth/session";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { FilePreviewPanel } from "@/components/sections/shared/files";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Money } from "@/components/ui/money";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { DateTile, ToggleRow } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { complianceApi, useQuery } from "@/data/api";
import { everyPage, useCursorList } from "@/hooks/use-cursor-list";
import { addMonths, daysBetween, periodOf, today } from "@/data/clock";
import {
  TAX_GROUP,
  taxKpis,
  taxPeriodLabel,
  taxReturnHref,
  type TaxRow,
} from "@/data/selectors/compliance";
import type { Document, TaxReturn } from "@/domain/compliance";
import { notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import {
  MarkFiledModal,
  PayReturnModal,
  TaxFiledChip,
} from "./tax-parts";

const TYPES = ["all", "vat", "paye", "wht", "cit"] as const;
const TYPE_LABEL: Record<(typeof TYPES)[number], string> = {
  all: "All",
  vat: "VAT",
  paye: "PAYE & RSSB",
  wht: "Withholding",
  cit: "Income tax",
};
const SPEC = {
  year: { ...parseAsString, default: "2026" },
  type: { ...parseAsEnum(TYPES), default: "all" as (typeof TYPES)[number] },
  q: { ...parseAsString, default: "" },
  due: {
    ...parseAsEnum(["30"] as const),
    default: undefined as "30" | undefined,
  },
  cal: {
    ...parseAsEnum(["month", "list"] as const),
    default: "month" as "month" | "list",
  },
  month: { ...parseAsString, default: "" },
};
const col = createColumnHelper<typeof dataTableFeatures, TaxRow>();
const REMIND_KEY = "pec:tax-reminders";
/** VAT, PAYE/RSSB and WHT have their own return pages (Q3); CIT stays in the register. */
const hasPage = (t: TaxReturn) =>
  t.type === "vat" || t.type === "paye" || t.type === "rssb" || t.type === "wht";
const returnHref = (r: TaxRow) =>
  hasPage(r.taxReturn) ? taxReturnHref(r.taxReturn) : undefined;
const daysLeftLabel = (d: number) =>
  d < 0
    ? `Overdue ${-d} day${d === -1 ? "" : "s"}`
    : d === 0
      ? "Due today"
      : `${d} day${d === 1 ? "" : "s"}`;

/** Reminder preference. shortcut: device-only (localStorage), move to user prefs on pec_server. */
function useReminders(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore(
    (fn) => (
      window.addEventListener("storage", fn),
      () => window.removeEventListener("storage", fn)
    ),
    () => localStorage.getItem(REMIND_KEY) !== "0",
    () => true,
  );
  return [
    v,
    (on) => (
      localStorage.setItem(REMIND_KEY, on ? "1" : "0"),
      window.dispatchEvent(new Event("storage"))
    ),
  ];
}

/** S48 Taxes hub: KPIs, deadlines calendar/list, register with filing and payment proof (?year&type&q&due&cal&month). */
export function TaxesHub() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => complianceApi.getTaxesHub(), []);
  const canEdit = useCan("taxes", "edit");
  const [filing, setFiling] = useState<TaxRow["taxReturn"]>();
  const [paying, setPaying] = useState<TaxRow["taxReturn"]>();
  const [proof, setProof] = useState<Document>();
  const [recording, setRecording] = useState(false);
  const [remind, setRemind] = useReminders();
  const d = data.data;
  const t = today();
  const all = (d?.rows ?? []).filter((r) =>
    r.taxReturn.period.startsWith(q.year),
  );
  const years = [
    ...new Set((d?.rows ?? []).map((r) => r.taxReturn.period.slice(0, 4))),
  ]
    .sort()
    .reverse();
  const needle = q.q.trim();
  const filters = {
    year: q.year,
    // PAYE and RSSB share a tab.
    type: q.type === "all" ? undefined : Object.entries(TAX_GROUP).filter(([, g]) => g === q.type).map(([t]) => t).join(","),
    q: needle || undefined,
    dueWithin: q.due ? 30 : undefined,
  };
  const list = useCursorList(complianceApi.pageTaxReturns, filters, 20);
  const rows = list.table.data;
  const countOf = (tab: (typeof TYPES)[number]) => (list.data?.counts ?? []).filter((c) => tab === "all" || TAX_GROUP[c.type as keyof typeof TAX_GROUP] === tab).reduce((sum, c) => sum + c.count, 0);
  const k = taxKpis(d?.rows ?? [], Number(q.year));
  const open = (d?.rows ?? [])
    .filter((r) => r.taxReturn.status !== "paid")
    .sort((a, b) => a.taxReturn.dueDate.localeCompare(b.taxReturn.dueDate));
  const docsOf = (id: string) => [...new Map([...(d?.documents ?? []), ...(list.data?.documents ?? [])].map((x) => [x.id, x])).values()].filter((x) => x.link?.id === id);
  const proofFile = proof && {
    id: proof.id,
    name: proof.name,
    sizeBytes: proof.sizeBytes,
    uploadedAt: proof.uploadedAt,
    uploader: docsOf(proof.link?.id ?? "").find((x) => x.id === proof.id)?.uploaderName,
    version: proof.version,
    locked: proof.locked,
    linkedTo: "Tax return",
  };
  const action = (r: TaxRow) => {
    const tr = r.taxReturn;
    if (tr.status === "paid") return null;
    if (tr.status === "filed" && (tr.type === "paye" || tr.type === "rssb"))
      return canEdit ? (
        <Button size="sm" variant="outline" asChild onClick={(e) => e.stopPropagation()}>
          <Link href={taxReturnHref(tr)}>Pay</Link>
        </Button>
      ) : null;
    if (tr.status === "filed")
      return canEdit ? (
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => (e.stopPropagation(), setPaying(tr))}
        >
          Record payment
        </Button>
      ) : null;
    return (
      <span className="flex gap-1.5">
        {hasPage(tr) ? (
          <Button
            size="sm"
            variant="outline"
            asChild
            onClick={(e) => e.stopPropagation()}
          >
            <Link href={taxReturnHref(tr)}>Prepare</Link>
          </Button>
        ) : null}
        {canEdit && !hasPage(tr) ? (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => (e.stopPropagation(), setFiling(tr))}
          >
            Mark filed
          </Button>
        ) : null}
      </span>
    );
  };
  const proofCell = (r: TaxRow) => {
    const docs = docsOf(r.taxReturn.id);
    if (!docs.length) return <span className="text-ink-5">—</span>;
    return (
      <span className="flex gap-1">
        {docs.map((doc) => (
          <Button
            key={doc.id}
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={(e) => (e.stopPropagation(), setProof(doc))}
            aria-label={`Open ${doc.name}`}
          >
            {/receipt/i.test(doc.name) ? <ReceiptIcon /> : <FileTextIcon />}{" "}
            {/receipt/i.test(doc.name) ? "Receipt" : "Ack"}
          </Button>
        ))}
      </span>
    );
  };
  const amountCell = (r: TaxRow) =>
    r.amount === undefined ? (
      <span className="text-xs text-ink-4">Not yet calculated</span>
    ) : (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
        {formatRWF(r.amount)}
        {r.estimate ? (
          <Chip tone="neutral" className="px-1.5 text-[10px]">
            Estimate
          </Chip>
        ) : null}
      </span>
    );
  const columns = col.columns([
    col.accessor("label", {
      header: "Tax",
      cell: (c) => (
        <span className="font-medium whitespace-nowrap">{c.getValue()}</span>
      ),
    }),
    col.accessor("period", {
      header: "Period",
      cell: (c) => <span className="whitespace-nowrap">{c.getValue()}</span>,
    }),
    col.accessor((r) => r.taxReturn.dueDate, {
      id: "due",
      header: "Due",
      cell: (c) => (
        <span
          className={cn(
            "whitespace-nowrap",
            c.row.original.state === "overdue" && "font-medium text-danger",
          )}
        >
          {formatDate(c.getValue())}
        </span>
      ),
    }),
    col.accessor((r) => r.amount ?? 0, {
      id: "amount",
      header: "Amount",
      cell: (c) => amountCell(c.row.original),
      meta: { numeric: true },
    }),
    col.display({
      id: "filed",
      header: "Status",
      cell: (c) => (
        <TaxFiledChip
          r={c.row.original.taxReturn}
          state={c.row.original.state}
        />
      ),
    }),
    
    col.display({
      id: "proof",
      header: "Proof",
      cell: (c) => proofCell(c.row.original),
      meta: { hideBelow: "xl" },
    }),
    col.display({
      id: "actions",
      header: "Actions",
      cell: (c) => action(c.row.original),
    }),
  ]);
  const vatHref = d ? `/taxes/vat/${d.vat.period}` : "#";
  return (
    <ListPage
      title="Taxes"
      description={
        d
          ? `Rwanda Revenue Authority · TIN ${d.company.tin.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")} · VAT registered`
          : "Rwanda Revenue Authority"
      }
      error={data.error && !d ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <SimpleSelect
            value={q.year}
            onChange={(v) => setQ({ year: v })}
            options={(years.length ? years : ["2026"]).map((y) => ({
              value: y,
              label: y,
            }))}
            aria-label="Year"
            className="w-24"
          />
          <Button variant="outline" asChild>
            <Link href="/taxes/payroll">Payroll run</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/taxes/registers">Registers</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/settings">
              <SettingsIcon /> Tax settings
            </Link>
          </Button>
          {canEdit ? (
            <Button
              onClick={() => setRecording(true)}
              className="max-md:hidden"
            >
              <PlusIcon /> Record a return
            </Button>
          ) : null}
        </>
      }
      kpis={
        <KpiRow className="max-sm:grid-cols-2">
          <KpiCard
            label="Due in next 30 days"
            icon={<CalendarClockIcon />}
            value={d ? k.dueSoon.amount : "—"}
            format={formatRWF}
            sub={
              d
                ? `${k.dueSoon.count} return${k.dueSoon.count === 1 ? "" : "s"}`
                : undefined
            }
            href="/taxes?due=30"
          />
          <KpiCard
            label={`Paid in ${q.year}`}
            icon={<LandmarkIcon />}
            value={d ? k.paidYtd : "—"}
            format={formatRWF}
          />
          <KpiCard
            label="Late returns"
            icon={k.late ? <TriangleAlertIcon /> : <CircleCheckIcon />}
            value={d ? k.late : "—"}
            tone={k.late ? "danger" : undefined}
            sub={
              d ? (
                k.late ? (
                  "File and pay to stop interest"
                ) : (
                  <Chip tone="success">
                    <CircleCheckIcon className="size-3" /> Nothing late
                  </Chip>
                )
              ) : undefined
            }
          />
          <KpiCard
            label={
              d
                ? `VAT ${taxPeriodLabel(d.vat.period)} (estimate)`
                : "VAT (estimate)"
            }
            icon={<CalculatorIcon />}
            value={d ? d.vat.payable : "—"}
            format={formatRWF}
            href={vatHref}
            sub={
              d
                ? `Output ${formatRWF(d.vat.output)} − Input ${formatRWF(d.vat.input)}`
                : undefined
            }
          />
        </KpiRow>
      }
      banner={
        <Callout tone="info" className="order-last text-sm">
          VAT and PAYE are prepared from the closed month. Until{" "}
          {taxPeriodLabel(periodOf(t))} is locked, its VAT draft updates
          automatically as sales and bills come in.
        </Callout>
      }
    >
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <DeadlinesCard
            rows={open}
            loading={data.loading && !d}
            view={q.cal}
            onView={(v) => setQ({ cal: v })}
            month={q.month || periodOf(t)}
            onMonth={(m) => setQ({ month: m })}
            remind={remind}
            onRemind={(v) => (
              setRemind(v),
              v
                ? notify.success("Reminders on: 7 and 2 days before")
                : notify.info("Tax reminders off")
            )}
          />
        </div>
        <Panel
          className="min-w-0 xl:col-span-7"
          title={`Tax register ${q.year}`}
          icon={<FileTextIcon />}
          action={
            <ExportMenu
              title={`Tax register ${q.year}`}
              module="taxes"
              noun="returns"
              rows={() => everyPage(complianceApi.pageTaxReturns, filters)}
              count={countOf(q.type)}
              columns={[
                { header: "Ref", value: (r) => r.taxReturn.ref },
                { header: "Tax", value: (r) => r.label },
                { header: "Period", value: (r) => r.period },
                { header: "Due", value: (r) => r.taxReturn.dueDate },
                { header: "Amount", value: (r) => r.amount ?? "" },
                { header: "Status", value: (r) => r.taxReturn.status },
                {
                  header: "RRA ref",
                  value: (r) => r.taxReturn.acknowledgement ?? "",
                },
              ]}
            />
          }
        >
          <div className="flex flex-col gap-3">
            <ListToolbar
              search={{
                value: q.q,
                onChange: (v) => setQ({ q: v }),
                placeholder: "Search returns…",
              }}
              chips={{
                label: "Tax type",
                options: TYPES.map((v) => ({
                  value: v,
                  label: TYPE_LABEL[v],
                  count: countOf(v),
                })),
                value: q.type,
                onChange: (v) => setQ({ type: v }),
              }}
              resultCount={q.due ? countOf(q.type) : undefined}
              noun="returns"
            />
            {q.due ? (
              <div>
                <Chip tone="brand" onRemove={() => setQ({ due: undefined })}>
                  Unpaid, due in 30 days
                </Chip>
              </div>
            ) : null}
            <DataTable
              data={rows}
              loading={list.table.loading}
              cursor={list.table.cursor}
              columns={columns}
              getRowId={(r) => r.taxReturn.id}
              skeletonRows={7}
              rowTone={(r) =>
                r.state === "overdue"
                  ? "danger"
                  : r.state === "due-soon" && r.taxReturn.status === "draft"
                    ? "warning"
                    : undefined
              }
              onRowClick={(r) => {
                const href = returnHref(r);
                if (href) router.push(href);
                else if (r.taxReturn.status === "draft" && canEdit)
                  setFiling(r.taxReturn);
                else if (r.taxReturn.status === "filed" && canEdit)
                  setPaying(r.taxReturn);
                else {
                  const doc = docsOf(r.taxReturn.id)[0];
                  if (doc) setProof(doc);
                }
              }}
              empty={
                <EmptyState
                  icon={<FileTextIcon />}
                  title={
                    (d?.rows ?? []).some((r) => r.taxReturn.period.startsWith(q.year))
                      ? "No returns match these filters"
                      : `No returns recorded for ${q.year} yet`
                  }
                  action={
                    (d?.rows ?? []).some((r) => r.taxReturn.period.startsWith(q.year)) ? (
                      <Button
                        variant="outline"
                        onClick={() =>
                          setQ({ type: "all", q: "", due: undefined })
                        }
                      >
                        Clear filters
                      </Button>
                    ) : canEdit ? (
                      <Button onClick={() => setRecording(true)}>
                        Record a return
                      </Button>
                    ) : undefined
                  }
                />
              }
              mobileCard={(r) => (
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {r.label} · {r.period}
                    </p>
                    <p className="text-xs text-ink-4">
                      Due {formatDate(r.taxReturn.dueDate, "medium")}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <TaxFiledChip r={r.taxReturn} state={r.state} />
                    </div>
                  </div>
                  <div className="text-right text-sm">{amountCell(r)}</div>
                </div>
              )}
            />
          </div>
        </Panel>
      </div>
      {canEdit ? (
        <div className="fixed inset-x-0 bottom-(--bottom-nav) z-30 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <Button className="w-full" onClick={() => setRecording(true)}>
            <PlusIcon /> Record a return
          </Button>
        </div>
      ) : null}
      <MarkFiledModal
        taxReturn={filing}
        open={!!filing}
        onOpenChange={(o) => !o && setFiling(undefined)}
      />
      <PayReturnModal
        key={paying?.id}
        taxReturn={paying}
        open={!!paying}
        onOpenChange={(o) => !o && setPaying(undefined)}
      />
      <FilePreviewPanel
        file={proofFile}
        open={!!proof}
        onOpenChange={(o) => !o && setProof(undefined)}
      />
      <RecordReturnModal
        open={recording}
        onOpenChange={setRecording}
        rows={open}
        onPick={(r) => (
          setRecording(false),
          hasPage(r.taxReturn)
            ? router.push(taxReturnHref(r.taxReturn))
            : setFiling(r.taxReturn)
        )}
      />
    </ListPage>
  );
}

/** "Record a return": choose an open return, then go to its worksheet or the filing form. */
function RecordReturnModal({
  open,
  onOpenChange,
  rows,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  rows: TaxRow[];
  onPick: (r: TaxRow) => void;
}) {
  const [id, setId] = useState("");
  const pick = rows.find((r) => r.taxReturn.id === id);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Record a return"
      description="Pick the tax and period. VAT opens its worksheet; others go straight to filing."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!pick} onClick={() => pick && onPick(pick)}>
            Continue
          </Button>
        </>
      }
    >
      <FormField label="Return" required>
        <SimpleSelect
          value={id}
          onChange={setId}
          placeholder="Choose a return"
          options={rows
            .filter((r) => r.taxReturn.status === "draft")
            .map((r) => ({
              value: r.taxReturn.id,
              label: `${r.label} · ${r.period} · due ${formatDate(r.taxReturn.dueDate)}`,
            }))}
          aria-label="Return"
        />
      </FormField>
    </Modal>
  );
}

const MONTH_FMT = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Days of a month grid (Mon-first), as ISO dates or null padding. */
function monthCells(period: string): (string | null)[] {
  const [y, m] = period.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (first + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: pad }, () => null);
  for (let d = 1; d <= days; d++)
    cells.push(`${period}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** Upcoming deadlines: compact month grid with dots (or a list) + the next returns + reminder switch. */
function DeadlinesCard({
  rows,
  loading,
  view,
  onView,
  month,
  onMonth,
  remind,
  onRemind,
}: {
  rows: TaxRow[];
  loading: boolean;
  view: "month" | "list";
  onView: (v: "month" | "list") => void;
  month: string;
  onMonth: (m: string) => void;
  remind: boolean;
  onRemind: (v: boolean) => void;
}) {
  const t = today();
  const byDay = new Map<string, TaxRow[]>();
  for (const r of rows)
    byDay.set(r.taxReturn.dueDate, [
      ...(byDay.get(r.taxReturn.dueDate) ?? []),
      r,
    ]);
  const next = periodOf(addMonths(`${month}-01`, 1));
  const nextCount = rows.filter((r) =>
    r.taxReturn.dueDate.startsWith(next),
  ).length;
  const shift = (n: number) => onMonth(periodOf(addMonths(`${month}-01`, n)));
  return (
    <Panel
      title="Upcoming deadlines"
      icon={<CalendarClockIcon />}
      action={
        <SegmentedControl
          size="sm"
          value={view}
          onChange={onView}
          segments={[
            { value: "month", label: "Month" },
            { value: "list", label: "List" },
          ]}
          aria-label="Deadline view"
        />
      }
      className="h-full"
    >
      {loading ? (
        <LinesSkeleton rows={6} />
      ) : (
        <div className="flex flex-col gap-4">
          {view === "month" ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Button
                  size="icon"
                  variant="outline"
                  className="size-8"
                  onClick={() => shift(-1)}
                  aria-label="Previous month"
                >
                  <ChevronLeftIcon />
                </Button>
                <span className="text-sm font-semibold">
                  {MONTH_FMT.format(new Date(`${month}-15T12:00:00Z`))}
                </span>
                <Button
                  size="icon"
                  variant="outline"
                  className="size-8"
                  onClick={() => shift(1)}
                  aria-label="Next month"
                >
                  <ChevronRightIcon />
                </Button>
              </div>
              <div
                role="grid"
                aria-label="Tax deadlines"
                className="grid grid-cols-7 gap-1 text-center text-xs"
              >
                {WEEKDAYS.map((w) => (
                  <span key={w} className="py-1 text-ink-4" aria-hidden>
                    {w}
                  </span>
                ))}
                {monthCells(month).map((d, i) => {
                  if (!d) return <span key={i} />;
                  const due = byDay.get(d);
                  const cell = (
                    <span
                      className={cn(
                        "relative mx-auto grid size-9 place-items-center rounded-full tabular-nums",
                        d === t && "font-semibold ring-2 ring-brand",
                        due &&
                          "cursor-pointer bg-warning-soft font-semibold text-warning hover:bg-warning-tint",
                      )}
                    >
                      {Number(d.slice(8))}
                      {due ? (
                        <span
                          aria-hidden
                          className="absolute bottom-1 size-1 rounded-full bg-current"
                        />
                      ) : null}
                    </span>
                  );
                  return due ? (
                    <Popover key={d}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          role="gridcell"
                          aria-label={`${formatDate(d, "medium")}: ${due.length} deadline${due.length === 1 ? "" : "s"}`}
                        >
                          {cell}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-72 p-3">
                        <p className="mb-2 text-sm font-semibold">
                          {formatDate(d, "long")}
                        </p>
                        <ul className="flex flex-col gap-1.5 text-sm">
                          {due.map((r) => (
                            <li
                              key={r.taxReturn.id}
                              className="flex justify-between gap-2"
                            >
                              {returnHref(r) ? (
                                <Link
                                  className="text-brand-ink hover:underline"
                                  href={returnHref(r)!}
                                >
                                  {r.label} {r.period}
                                </Link>
                              ) : (
                                <span>
                                  {r.label} {r.period}
                                </span>
                              )}
                              <span className="tabular-nums">
                                {r.amount !== undefined
                                  ? formatRWF(r.amount)
                                  : "—"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <span key={d} role="gridcell">
                      {cell}
                    </span>
                  );
                })}
              </div>
              {nextCount ? (
                <button
                  type="button"
                  onClick={() => shift(1)}
                  className="mt-2 text-xs font-medium text-brand-ink hover:underline"
                >
                  Next month: {nextCount} deadline{nextCount === 1 ? "" : "s"} →
                </button>
              ) : null}
            </div>
          ) : null}
          <div>
            <h3 className="mb-1 text-sm font-semibold">Next</h3>
            {rows.length === 0 ? (
              <p className="py-4 text-sm text-ink-4">
                Nothing due. Every return is filed and paid.
              </p>
            ) : (
              <ul className="divide-y divide-divider">
                {rows.slice(0, view === "list" ? 12 : 4).map((r) => {
                  const days = daysBetween(t, r.taxReturn.dueDate);
                  const body = (
                    <DateTile
                      date={new Date(`${r.taxReturn.dueDate}T12:00:00+02:00`)}
                      title={`${r.label} – ${r.period}`}
                      meta={
                        r.amount === undefined
                          ? "Not yet calculated"
                          : r.estimate
                            ? "Estimate"
                            : undefined
                      }
                      aside={
                        <span className="flex items-center gap-2">
                          {r.amount !== undefined ? (
                            <Money
                              amount={r.amount}
                              className="text-sm font-medium"
                            />
                          ) : (
                            <span className="text-ink-5">—</span>
                          )}
                          <Chip
                            tone={
                              days < 0
                                ? "danger"
                                : days <= 14
                                  ? "warning"
                                  : "info"
                            }
                          >
                            {daysLeftLabel(days)}
                          </Chip>
                        </span>
                      }
                    />
                  );
                  return (
                    <li key={r.taxReturn.id}>
                      {returnHref(r) ? (
                        <Link
                          href={returnHref(r)!}
                          className="block rounded-md hover:bg-sunken"
                        >
                          {body}
                        </Link>
                      ) : (
                        body
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <div>
                <ToggleRow
                  id="tax-remind"
                  label="Remind me 7 and 2 days before"
                  checked={remind}
                  onCheckedChange={onRemind}
                />
              </div>
            </TooltipTrigger>
            <TooltipContent>
              Urgent tax deadlines always send by SMS 2 days before.
            </TooltipContent>
          </Tooltip>
        </div>
      )}
    </Panel>
  );
}
