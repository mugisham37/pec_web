"use client";

import { downloadDocument } from "@/components/sections/shared/files";

import {
  CalendarClockIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileBarChartIcon,
  PlusIcon,
  StarIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan } from "@/components/auth/session";
import { IS_API } from "@/data/api/source";
import { KpiCard, Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import {
  GroupedMoneyTable,
  type MoneyLine,
} from "@/components/blocks/grouped-money-table";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NotFoundState,
  NoResultsState,
} from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FilterChipGroup } from "@/components/ui/filters";
import { FormField } from "@/components/ui/form-field";
import { DeltaChip } from "@/components/ui/indicators";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Switch } from "@/components/ui/switch";
import { financeApi, reportsApi, useQuery } from "@/data/api";
import type { Schedule } from "@/data/api/reports";
import {
  addMonths,
  lastPeriods,
  periodEnd,
  periodOf,
  periodStart,
  today,
} from "@/data/clock";
import {
  monthLabel,
  PNL_COLUMNS,
  type PnlColumn,
} from "@/data/selectors/finance-views";
import {
  REPORT_CATEGORIES,
  REPORTS,
  isViewer,
  reportBySlug,
  type Report,
} from "@/data/selectors/reports";
import { errorText, notify } from "@/lib/feedback";
import {
  formatDate,
  formatDelta,
  formatPercent,
  formatRelative,
  formatRWF,
} from "@/lib/format";
import { departments } from "@/lib/tones";
import {
  parseAsBoolean,
  parseAsEnum,
  parseAsPeriod,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { KPI_STRIP, SimpleSelect, usePhoneMoney } from "./parts";

const CATS = ["all", ...REPORT_CATEGORIES.map((c) => c.value)] as const;
type Cat = (typeof CATS)[number];
const GSPEC = {
  category: { ...parseAsEnum(CATS), default: "all" as Cat },
  q: { ...parseAsString, default: "" },
  schedule: { ...parseAsString, default: "" },
};
const catLabel = (c: string) =>
  REPORT_CATEGORIES.find((x) => x.value === c)?.label ?? c;
const catColor = (c: string) =>
  c === "real-estate" || c === "events" || c === "ecommerce"
    ? departments[c].color
    : c === "tax"
      ? "var(--warning)"
      : "var(--success)";

/** Tiny decorative thumbnail: bar heights are a stable hash of the slug. */
function Thumb({ r, className }: { r: Report; className?: string }) {
  const h = [...r.slug].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
  const bars = Array.from({ length: 8 }, (_, i) => 30 + ((h * (i + 3)) % 70));
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-16 items-end gap-1 rounded-lg bg-sunken px-3 pb-2",
        r.thumb === "hbars" &&
          "flex-col items-start justify-center gap-1.5 pb-0",
        className,
      )}
    >
      {r.thumb === "hbars"
        ? bars.slice(0, 4).map((b, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full"
              style={{
                width: `${b}%`,
                background: catColor(r.category),
                opacity: 0.85,
              }}
            />
          ))
        : bars.map((b, i) => (
            <span
              key={i}
              className="flex-1 rounded-t-sm"
              style={{
                height: `${r.thumb === "line" || r.thumb === "gauge" ? 20 + i * 9 : b}%`,
                background: catColor(r.category),
                opacity: r.thumb === "table" || r.thumb === "doc" ? 0.25 : 0.8,
              }}
            />
          ))}
    </div>
  );
}

/** S45: report gallery with favourites, categories, schedules and recent exports. */
export function ReportsGallery() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(GSPEC);
  const st = useQuery(() => reportsApi.getReportsState(), []);
  const canSee = {
    "real-estate": useCan("real-estate", "view"),
    events: useCan("events", "view"),
    ecommerce: useCan("ecommerce", "view"),
    tax: useCan("taxes", "view"),
    operations: useCan("requisitions", "view"),
    finance: useCan("reports", "view"),
  };
  const visible = REPORTS.filter((r) => canSee[r.category]);
  const needle = q.q.trim().toLowerCase();
  const shown = visible.filter(
    (r) =>
      (q.category === "all" || r.category === q.category) &&
      (!needle || `${r.title} ${r.description}`.toLowerCase().includes(needle)),
  );
  const s = st.data;
  const open = (r: Report) => {
    void reportsApi.markOpened(r.slug);
    router.push(r.href);
  };
  const fav = async (slug: string) => {
    try {
      const on = await reportsApi.toggleFavourite(slug);
      notify.success(on ? "Added to favourites." : "Removed from favourites.");
      st.retry();
    } catch (e) {
      notify.error("Couldn't save.", { description: errorText(e) });
    }
  };
  const counts = Object.fromEntries(
    CATS.map((c) => [
      c,
      c === "all"
        ? visible.length
        : visible.filter((r) => r.category === c).length,
    ]),
  );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Reports"
        description={`${visible.length} reports · data up to ${formatDate(today(), "medium")}`}
        actions={
          <Button variant="outline" onClick={() => setQ({ schedule: "new" })}>
            <CalendarClockIcon /> Schedule a report
          </Button>
        }
      />
      {s?.favourites.length ? (
        <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
          {s.favourites
            .map(reportBySlug)
            .filter((r): r is Report => !!r && canSee[r.category])
            .map((r) => (
              <button
                key={r.slug}
                type="button"
                onClick={() => open(r)}
                className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 text-left shadow-xs hover:shadow-raised"
              >
                <StarIcon
                  className="size-4 shrink-0 fill-brand text-brand"
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.title}</span>
                  <span className="block text-xs text-ink-4">
                    {s.opened[r.slug]
                      ? `Opened ${formatRelative(s.opened[r.slug]!)}`
                      : "Not opened yet"}
                  </span>
                </span>
                <Thumb
                  r={r}
                  className="h-10 w-24 shrink-0 px-2 pb-1 max-sm:hidden"
                />
              </button>
            ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <SearchInput
          value={q.q}
          onChange={(e) => setQ({ q: e.target.value })}
          placeholder="Search reports, e.g. VAT, rent roll, ticket sales"
          className="min-w-0 flex-1 sm:max-w-md"
          aria-label="Search reports"
        />
        <FilterChipGroup
          className="lg:hidden"
          options={CATS.filter((c) => counts[c]).map((c) => ({
            value: c,
            label: c === "all" ? "All" : catLabel(c),
            count: counts[c],
          }))}
          value={q.category}
          onChange={(v) => setQ({ category: v })}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_300px]">
        <nav aria-label="Categories" className="max-lg:hidden">
          <Panel title="Categories" bodyClassName="px-2 pb-2">
            {CATS.filter((c) => counts[c]).map((c) => (
              <button
                key={c}
                type="button"
                aria-current={q.category === c ? "true" : undefined}
                onClick={() => setQ({ category: c })}
                className={cn(
                  "flex w-full justify-between rounded-control px-3 py-2 text-sm hover:bg-sunken",
                  q.category === c && "bg-brand-tint font-medium",
                )}
              >
                {c === "all" ? "All" : catLabel(c)}
                <span className="tabular-nums text-ink-3">{counts[c]}</span>
              </button>
            ))}
          </Panel>
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          {!shown.length ? (
            <NoResultsState
              icon={<FileBarChartIcon />}
              title={needle ? `No reports match “${q.q}”.` : "No reports here."}
              onClear={() => setQ({ q: "", category: "all" })}
            />
          ) : (
            REPORT_CATEGORIES.filter((c) =>
              shown.some((r) => r.category === c.value),
            ).map((c) => (
              <section key={c.value} aria-label={c.label}>
                <h2 className="mb-2 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
                  {c.label}
                </h2>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                  {shown
                    .filter((r) => r.category === c.value)
                    .map((r) => (
                      <li
                        key={r.slug}
                        className="group relative flex flex-col gap-2 rounded-card border border-line bg-surface p-3 shadow-xs hover:shadow-raised"
                      >
                        <Thumb r={r} />
                        <button
                          type="button"
                          onClick={() => open(r)}
                          className="text-left font-semibold after:absolute after:inset-0"
                        >
                          {r.title}
                        </button>
                        <p className="text-sm text-ink-3">{r.description}</p>
                        <div className="relative z-[1] mt-auto flex items-center gap-2 text-xs text-ink-4">
                          <span
                            className="size-2 rounded-full"
                            style={{ background: catColor(r.category) }}
                            aria-hidden
                          />
                          {catLabel(r.category)}
                          <Chip
                            tone={isViewer(r) ? "brand" : "neutral"}
                            className="px-1.5 text-[10px]"
                            title={
                              isViewer(r)
                                ? "Statement viewer with export"
                                : "Opens the live list that shows these figures"
                            }
                          >
                            {isViewer(r) ? "Report" : "Live list"}
                          </Chip>
                          <button
                            type="button"
                            aria-label={
                              s?.favourites.includes(r.slug)
                                ? `Remove ${r.title} from favourites`
                                : `Add ${r.title} to favourites`
                            }
                            aria-pressed={!!s?.favourites.includes(r.slug)}
                            onClick={() => fav(r.slug)}
                            className="ml-auto grid size-7 place-items-center rounded-control hover:bg-subtle"
                          >
                            <StarIcon
                              className={cn(
                                "size-4",
                                s?.favourites.includes(r.slug) &&
                                  "fill-brand text-brand",
                              )}
                            />
                          </button>
                          <button
                            type="button"
                            aria-label={`Schedule ${r.title}`}
                            onClick={() => setQ({ schedule: r.slug })}
                            className="grid size-7 place-items-center rounded-control hover:bg-subtle"
                          >
                            <CalendarClockIcon className="size-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <div className="flex flex-col gap-4 lg:col-span-2 xl:col-span-1">
          <Panel title="Scheduled">
            {st.error && !s ? (
              <ErrorState title="Couldn't load schedules." onRetry={st.retry} />
            ) : (
              <ul className="flex flex-col gap-3">
                {s?.schedules.map((x) => (
                  <ScheduleRow key={x.id} x={x} onChange={st.retry} />
                ))}
              </ul>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => setQ({ schedule: "new" })}
            >
              <PlusIcon /> Schedule a report
            </Button>
          </Panel>
          <Panel title="Recent exports">
            <ul className="flex flex-col gap-3">
              {s?.exports.map((e) => (
                <li key={e.id} className="flex items-center gap-3 text-sm">
                  <span className="rounded-md bg-sunken px-1.5 py-0.5 text-[11px] font-semibold uppercase">
                    {e.name.split(".").pop()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.name}</span>
                    <span className="text-xs text-ink-4">
                      {/* Printed files have no known size (api mode). */}
                      {e.sizeBytes
                        ? `${e.sizeBytes >= 1e6 ? `${(e.sizeBytes / 1e6).toFixed(1)} MB` : `${Math.round(e.sizeBytes / 1e3)} KB`} · `
                        : ""}
                      {formatDate(e.at, "short")}
                    </span>
                  </span>
                  {IS_API ? null : (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Download ${e.name}`}
                      onClick={() => downloadDocument({ name: e.name, uploadedAt: e.at })}
                    >
                      <DownloadIcon />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
      {q.schedule ? (
        <ScheduleModal
          slug={q.schedule === "new" ? "" : q.schedule}
          reports={visible}
          onClose={() => (setQ({ schedule: "" }), st.retry())}
        />
      ) : null}
    </div>
  );
}

function ScheduleRow({ x, onChange }: { x: Schedule; onChange: () => void }) {
  const r = reportBySlug(x.slug);
  return (
    <li className="flex items-center gap-3 text-sm">
      <CalendarClockIcon className="size-4 shrink-0 text-ink-4" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {r?.title ?? x.slug} · {x.frequency}
        </span>
        <span className="block truncate text-xs text-ink-4">
          {[x.day, x.time].filter(Boolean).join(" ")} →{" "}
          {x.recipients.join(", ")}
        </span>
      </span>
      <Switch
        aria-label={`${x.active ? "Pause" : "Resume"} ${r?.title ?? x.slug}`}
        checked={x.active}
        onCheckedChange={async (on) => {
          await reportsApi.setScheduleActive(x.id, on);
          notify.success(on ? "Schedule resumed." : "Schedule paused.");
          onChange();
        }}
      />
    </li>
  );
}

function ScheduleModal({
  slug,
  reports,
  onClose,
}: {
  slug: string;
  reports: Report[];
  onClose: () => void;
}) {
  const [f, setF] = useState<
    Omit<Schedule, "id" | "active" | "recipients"> & { recipients: string }
  >({
    slug: slug || "profit-loss",
    frequency: "monthly",
    day: "1",
    time: "07:00",
    recipients: "",
    format: "pdf",
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await reportsApi.saveSchedule({
        ...f,
        recipients: f.recipients
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      notify.success(
        `Scheduled ${reportBySlug(f.slug)?.title ?? "report"} · ${f.frequency}.`,
      );
      onClose();
    } catch (e) {
      notify.error("Couldn't schedule.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Schedule a report"
      description="PEC emails the export on schedule."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            Schedule
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Report" htmlFor="sc-r" className="sm:col-span-2">
          <SimpleSelect
            id="sc-r"
            value={f.slug}
            onChange={(v) => setF({ ...f, slug: v })}
            options={reports.map((r) => ({ value: r.slug, label: r.title }))}
          />
        </FormField>
        <FormField label="Frequency" htmlFor="sc-f">
          <SimpleSelect
            id="sc-f"
            value={f.frequency}
            onChange={(v) =>
              setF({
                ...f,
                frequency: v,
                day: v === "weekly" ? "Mon" : v === "monthly" ? "1" : "",
              })
            }
            options={[
              { value: "daily", label: "Daily" },
              { value: "weekly", label: "Weekly" },
              { value: "monthly", label: "Monthly" },
            ]}
          />
        </FormField>
        <FormField label="Time" htmlFor="sc-t">
          <Input
            id="sc-t"
            type="time"
            value={f.time}
            onChange={(e) => setF({ ...f, time: e.target.value })}
          />
        </FormField>
        <FormField
          label="Send to"
          htmlFor="sc-to"
          required
          helper="Names or teams, separated by commas."
          className="sm:col-span-2"
        >
          <Input
            id="sc-to"
            value={f.recipients}
            onChange={(e) => setF({ ...f, recipients: e.target.value })}
            placeholder="CEO, Finance"
          />
        </FormField>
        <FormField label="Format" htmlFor="sc-fmt">
          <SimpleSelect
            id="sc-fmt"
            value={f.format}
            onChange={(v) => setF({ ...f, format: v })}
            options={[
              { value: "pdf", label: "PDF" },
              { value: "xlsx", label: "Excel" },
              { value: "csv", label: "CSV" },
            ]}
          />
        </FormField>
      </div>
    </Modal>
  );
}

/** /reports/<unknown slug>. */
export function ReportNotFound({ slug }: { slug: string }) {
  return (
    <NotFoundState
      path={`/reports/${slug}`}
      homeHref="/reports"
      title="We can't find that report"
      description="The link may be old. Every report is listed on the reports page."
    />
  );
}

/* ───────────── S46 Profit & loss ───────────── */

const PSPEC = {
  period: { ...parseAsPeriod, default: periodOf(today()) },
  compare: {
    ...parseAsEnum(["prev-month", "prev-year"] as const),
    default: "prev-month" as "prev-month" | "prev-year",
  },
  split: {
    ...parseAsEnum(["department", "none"] as const),
    default: "department" as "department" | "none",
  },
  pct: { ...parseAsBoolean, default: false },
  line: { ...parseAsString, default: "" },
  col: { ...parseAsString, default: "" },
};
const COL_LABEL: Record<PnlColumn, string> = {
  "real-estate": "Real Estate",
  events: "Events",
  ecommerce: "E-commerce",
  shared: "Shared",
};
const capped = (p: string) => ({
  from: periodStart(p),
  to: periodEnd(p) > today() ? today() : periodEnd(p),
});
const shift = (p: string, months: number) =>
  periodOf(addMonths(periodStart(p), months));

export function ProfitLossPage() {
  const { money, full } = usePhoneMoney();
  const [q, setQ] = useQueryStates(PSPEC);
  const cmpPeriod = shift(q.period, q.compare === "prev-year" ? -12 : -1);
  const cur = capped(q.period);
  const cmp = { from: periodStart(cmpPeriod), to: periodEnd(cmpPeriod) };
  const res = useQuery(
    () => financeApi.getPnl(cur, cmp),
    [cur.from, cur.to, cmp.from],
  );
  const p = res.data;
  const periods = lastPeriods(12).reverse();
  const split = q.split === "department" && !p?.scope;
  const short = (x: string) => monthLabel(x).replace(/^(\w{3})\w*/, "$1");
  const columns = [
    ...(split
      ? PNL_COLUMNS.map((c) => ({
          key: c,
          label: COL_LABEL[c],
          dot: c === "shared" ? "var(--ink-4)" : departments[c].color,
        }))
      : []),
    {
      key: "total",
      label: `Total ${short(q.period).slice(0, 3)}`,
      emphasis: true,
    },
    { key: "compare", label: short(cmpPeriod).slice(0, 3) },
  ];
  const change = (a: number, b: number) =>
    b ? (
      <span className={cn("text-xs", a >= b ? "text-success" : "text-danger")}>
        {formatDelta((a - b) / Math.abs(b), 1)}
      </span>
    ) : null;
  const pctOf = (n: number) =>
    q.pct && p?.revenue.total ? (
      <span className="ml-1 text-[11px] text-ink-4">
        {formatPercent(n / p.revenue.total)}
      </span>
    ) : null;
  const row = (
    kind: "line" | "subtotal" | "result",
    id: string,
    label: React.ReactNode,
    v: { values: Record<PnlColumn, number>; total: number; compare: number },
  ): MoneyLine => ({
    kind,
    id,
    label: (
      <>
        {label}
        {pctOf(v.total)}
      </>
    ),
    values: Object.fromEntries(
      Object.entries({
        ...(split ? v.values : {}),
        total: v.total,
        compare: v.compare,
      }).map(([k, n]) => [k, n === 0 ? null : n]),
    ),
    trailing: change(v.total, v.compare),
  });
  const lines: MoneyLine[] = p
    ? [
        { kind: "section", label: "Revenue" },
        ...p.lines
          .filter((l) => l.section === "revenue")
          .map((l) => row("line", l.code, l.name, l)),
        row("subtotal", "rev", "Total revenue", p.revenue),
        { kind: "section", label: "Cost of sales" },
        ...p.lines
          .filter((l) => l.section === "cost")
          .map((l) => row("line", l.code, l.name, l)),
        row("subtotal", "gross", "Gross profit", p.gross),
        { kind: "section", label: "Operating expenses" },
        ...p.lines
          .filter((l) => l.section === "opex")
          .map((l) => row("line", l.code, l.name, l)),
        row(
          "subtotal",
          "costs",
          "Total expenses (incl. cost of sales)",
          p.costs,
        ),
        row("result", "net", "Net profit", p.net),
      ]
    : [];
  const drillSpan = q.col === "compare" ? cmp : cur;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        back={{ href: "/reports", label: "Reports" }}
        title="Profit & loss"
        description={`${monthLabel(q.period)} · compared with ${monthLabel(cmpPeriod)} · cash basis${p?.scope ? ` · ${departments[p.scope as keyof typeof departments]?.label ?? p.scope} only` : ""}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/reports?schedule=profit-loss">
                <CalendarClockIcon /> Schedule
              </Link>
            </Button>
            <Button
              onClick={() =>
                notify
                  .promise(
                    reportsApi.recordExport(
                      "profit-loss",
                      `P&L ${short(q.period)}.pdf`,
                      1_180_000,
                    ),
                    {
                      loading: "Preparing export…",
                      success: `Exported P&L ${short(q.period)}.`,
                      error: "Export failed — try again.",
                    },
                  )
                  .then(() => window.print())
              }
            >
              <DownloadIcon /> Export
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SimpleSelect
          aria-label="Period"
          value={q.period}
          onChange={(v) => setQ({ period: v, line: "", col: "" })}
          options={periods.map((x) => ({ value: x, label: short(x) }))}
          className="w-32"
        />
        <SimpleSelect
          aria-label="Compare with"
          value={q.compare}
          onChange={(v) => setQ({ compare: v })}
          options={[
            { value: "prev-month", label: `vs ${short(shift(q.period, -1))}` },
            { value: "prev-year", label: `vs ${short(shift(q.period, -12))}` },
          ]}
          className="w-36"
        />
        {!p?.scope ? (
          <SimpleSelect
            aria-label="Split"
            value={q.split}
            onChange={(v) => setQ({ split: v })}
            options={[
              { value: "department", label: "By department" },
              { value: "none", label: "Company total" },
            ]}
            className="w-40"
          />
        ) : null}
        <label className="ml-1 flex items-center gap-2 text-sm">
          Show %{" "}
          <Switch checked={q.pct} onCheckedChange={(v) => setQ({ pct: v })} />
        </label>
      </div>
      {res.error && !p ? (
        <ErrorState
          title="Couldn't load the P&L."
          description={errorText(res.error)}
          onRetry={res.retry}
        />
      ) : !p ? (
        <LinesSkeleton rows={14} />
      ) : (
        <>
          {!p.locked ? (
            <Callout tone="info">
              {monthLabel(q.period)} isn&apos;t locked yet — numbers may still
              change.{" "}
              <Link className="underline" href={`/finance/close/${q.period}`}>
                Month-end close
              </Link>
            </Callout>
          ) : null}
          <div className={`${KPI_STRIP} sm:grid-cols-3`}>
            <KpiCard
              label="Revenue"
              icon={<WalletIcon />}
              value={money(p.revenue.total)}
              valueTitle={full(p.revenue.total)}
              unit="RWF"
              delta={
                p.revenue.compare ? (
                  <DeltaChip
                    value={
                      (p.revenue.total - p.revenue.compare) /
                      Math.abs(p.revenue.compare)
                    }
                  />
                ) : undefined
              }
            />
            <KpiCard
              label="Expenses"
              icon={<TrendingDownIcon />}
              value={money(p.costs.total)}
              valueTitle={full(p.costs.total)}
              unit="RWF"
              delta={
                p.costs.compare ? (
                  <DeltaChip
                    goodWhenUp={false}
                    value={
                      (p.costs.total - p.costs.compare) /
                      Math.abs(p.costs.compare)
                    }
                  />
                ) : undefined
              }
            />
            <KpiCard
              label="Net profit"
              icon={<TrendingUpIcon />}
              tone={p.net.total < 0 ? "danger" : undefined}
              value={money(p.net.total)}
              valueTitle={full(p.net.total)}
              unit="RWF"
              delta={
                p.net.compare ? (
                  <DeltaChip
                    value={
                      (p.net.total - p.net.compare) / Math.abs(p.net.compare)
                    }
                  />
                ) : undefined
              }
              sub={
                p.revenue.total
                  ? `${formatPercent(p.net.total / p.revenue.total)} margin`
                  : undefined
              }
            />
          </div>
          {p.lines.length ? (
            <GroupedMoneyTable
              // Tighter cells below xl so 1024 fits without sideways scroll where possible; Line column stays sticky.
              className="xl:[&_tbody_th]:whitespace-nowrap max-xl:text-[13px] max-xl:[&_td]:px-2 max-xl:[&_th]:px-2 max-xl:[&_tbody_th]:min-w-32"
              columns={columns}
              lines={lines}
              trailingLabel="Change"
              activeCell={
                q.line ? { lineId: q.line, columnKey: q.col } : undefined
              }
              onCellClick={(line, col) => setQ({ line, col })}
            />
          ) : (
            <EmptyState
              icon={<FileBarChartIcon />}
              title={`Nothing posted in ${monthLabel(q.period)} yet.`}
            />
          )}
        </>
      )}
      {q.line ? (
        <DrillPanel
          code={q.line}
          col={
            (q.col === "compare" || q.col === "total" ? "total" : q.col) as
              PnlColumn | "total"
          }
          span={drillSpan}
          label={
            q.col === "compare" ? monthLabel(cmpPeriod) : monthLabel(q.period)
          }
          onClose={() => setQ({ line: "", col: "" })}
        />
      ) : null}
    </div>
  );
}

function DrillPanel({
  code,
  col,
  span,
  label,
  onClose,
}: {
  code: string;
  col: PnlColumn | "total";
  span: { from: string; to: string };
  label: string;
  onClose: () => void;
}) {
  const res = useQuery(
    () => financeApi.getPnlDrill(code, col, span),
    [code, col, span.from, span.to],
  );
  const d = res.data;
  const total = d?.rows.reduce((s, t) => s + t.amount, 0) ?? 0;
  return (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      title={d?.name ?? "Transactions"}
      description={`${col === "total" ? "All departments" : COL_LABEL[col]} · ${label}`}
      footer={
        <Button asChild>
          <Link
            href={`/finance/transactions?from=${span.from}&to=${span.to}&q=${encodeURIComponent(d?.name ?? "")}`}
          >
            <ExternalLinkIcon /> Open in transactions
          </Link>
        </Button>
      }
    >
      {res.error && !d ? (
        <ErrorState title="Couldn't load transactions." onRetry={res.retry} />
      ) : !d ? (
        <LinesSkeleton rows={4} />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-2xl font-semibold tabular-nums">
            {formatRWF(total)} RWF
          </p>
          <p className="text-sm font-medium">Transactions ({d.rows.length})</p>
          <ul className="divide-y divide-divider">
            {d.rows.map((t) => (
              <li key={t.id}>
                <Link
                  href={t.ref ? `/finance/transactions/${t.ref}` : "/finance/transactions"}
                  className="flex gap-3 py-2.5 text-sm hover:bg-sunken"
                >
                  <span className="w-12 shrink-0 text-ink-4">
                    {formatDate(t.date, "short")}
                  </span>
                  <span className="min-w-0 flex-1">
                    {t.description}
                    <span className="block text-xs text-ink-4">
                      {t.counterparty}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatRWF(t.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </SidePanel>
  );
}
