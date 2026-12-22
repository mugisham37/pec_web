"use client";

import {
  AlertTriangleIcon,
  Building2Icon,
  MegaphoneIcon,
  MusicIcon,
  ShieldIcon,
  TruckIcon,
  UsersIcon,
  UtensilsIcon,
  type LucideIcon,
  ArrowLeftIcon,
  BarChart3Icon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  HandshakeIcon,
  LightbulbIcon,
  LockIcon,
  PlusIcon,
  ShieldCheckIcon,
  StoreIcon,
  TicketIcon,
  TrendingUpIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { ErrorState, NoAccess } from "@/components/blocks/states";
import { BarLineChart, ChartCard, TrendChart } from "@/components/charts";
import { UploadModal } from "@/components/sections/shared/files";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { eventsApi, useDb, useQuery, type ApiError } from "@/data/api";
import type { EventReport as Report } from "@/data/api/events";
import { now } from "@/data/clock";
import { canClose, eventPhase } from "@/data/selectors";
import { downloadCsv, toCsv } from "@/lib/csv";
import { errorText, notify } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatDate,
  formatPercent,
  formatRWF,
  formatSignedRWF,
} from "@/lib/format";
import { chartColor } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { ReminderModal } from "@/components/sections/shared/reminder-modal";
import { ProgressRing } from "@/components/ui/progress-ring";
import { EventHeader } from "./event-detail";
import { ChannelBreakdown } from "./parts";

/** Prefilled "please upload the receipt" message to the person who can fix it (shared ReminderModal). */
export function ReceiptReminderModal({ billId, onClose }: { billId: string; onClose: () => void }) {
  const db = useDb();
  const { user } = useSession();
  const bill = db.bills.find((b) => b.id === billId);
  const event = db.events.find((e) => e.id === bill?.source?.id);
  // The person to remind: someone else on the event team (the bill's creator is usually the manager).
  const to = db.users.find((u) => u.id === event?.team.find((id) => id !== user?.id)) ?? db.users.find((u) => u.id === bill?.createdBy);
  if (!bill || !to) return null;
  return (
    <ReminderModal
      toName={to.name}
      defaultMessage={`Please upload the receipt for ${bill.description.split(" – ")[0]} (${bill.supplierName}), ${formatRWF(bill.net, true)}, ${event?.name ?? ""}.`}
      onSend={(msg) => eventsApi.sendReceiptReminder(bill.id, to.id, msg)}
      onClose={onClose}
    />
  );
}

const COST_ICON: Record<string, LucideIcon> = { venue: Building2Icon, production: MusicIcon, marketing: MegaphoneIcon, staffing: UsersIcon, catering: UtensilsIcon, logistics: TruckIcon, security: ShieldIcon };

/** Final P&L: income groups (tickets expand per category), costs against budget, net profit. */
export function ProfitLossStatement({ r }: { r: Report }) {
  const [open, setOpen] = useState(true);
  const m = r.money;
  const tickets = m.income.find((l) => l.key === "tickets");
  const otherIncome = m.income.filter((l) => l.key !== "tickets");
  return (
    <Panel title="Profit & loss" icon={<BarChart3Icon />}>
      <h3 className="mt-1 mb-2 text-xs font-semibold tracking-wide text-ink-4 uppercase">
        Income
      </h3>
      <ul className="flex flex-col">
        {tickets ? (
          <li className="border-b border-divider pb-2">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="flex w-full items-start gap-2.5 py-1.5 text-left"
            >
              <TicketIcon className="mt-0.5 size-4 text-ink-4" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-sm font-medium">
                  Ticket sales{" "}
                  {open ? (
                    <ChevronDownIcon className="size-3.5" />
                  ) : (
                    <ChevronRightIcon className="size-3.5" />
                  )}
                </span>
                <span className="block text-xs text-ink-4">
                  {tickets.detail}
                </span>
              </span>
              <span className="text-sm font-semibold tabular-nums">
                + {formatRWF(tickets.amount)}
              </span>
            </button>
            {open ? (
              <ul className="ml-6 flex flex-col gap-1 border-l border-divider pl-4 text-[13px]">
                {r.summary.byType.map((b) => (
                  <li
                    key={b.ticketType.id}
                    className="flex justify-between gap-3"
                  >
                    <span className="text-ink-3">
                      {b.ticketType.name} · {b.sold.toLocaleString("en-US")} ×{" "}
                      {formatRWF(b.ticketType.price)}
                    </span>
                    <span className="tabular-nums">{formatRWF(b.revenue)}</span>
                  </li>
                ))}
                {r.summary.comps ? (
                  <li className="flex justify-between gap-3 text-ink-4">
                    <span>Complimentary · {r.summary.comps}</span>
                    <span>0</span>
                  </li>
                ) : null}
                <li>
                  <Link
                    href={`/events/${r.event.slug}/attendees`}
                    className="text-xs font-medium text-brand-ink hover:underline"
                  >
                    See {r.summary.sold.toLocaleString("en-US")} tickets →
                  </Link>
                </li>
              </ul>
            ) : null}
          </li>
        ) : null}
        {otherIncome.map((l) => (
          <li
            key={l.key}
            className="flex items-start gap-2.5 border-b border-divider py-2"
          >
            {l.key === "sponsorship" ? (
              <HandshakeIcon className="mt-0.5 size-4 text-ink-4" />
            ) : (
              <StoreIcon className="mt-0.5 size-4 text-ink-4" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{l.label}</span>
              <span className="block text-xs text-ink-4">{l.detail}</span>
            </span>
            <span className="text-sm font-semibold tabular-nums">
              + {formatRWF(l.amount)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between rounded-control bg-subtle px-3 py-2 text-sm font-semibold">
        <span>Total income</span>
        <span className="tabular-nums">{formatRWF(m.totalIncome)}</span>
      </div>
      <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide text-ink-4 uppercase">
        Costs
      </h3>
      <ul className="flex flex-col divide-y divide-divider">
        {m.costs.map((c) => {
          const delta = c.budget ? (c.actual - c.budget) / c.budget : 0;
          const missing = c.missingReceipts.length > 0;
          return (
            <li
              key={c.category}
              className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto_6.5rem] items-center gap-2 py-2 text-sm"
            >
              {(() => {
                const Icon = COST_ICON[c.category] ?? Building2Icon;
                return <Icon aria-hidden className="size-4 text-ink-4" />;
              })()}
              <span className="min-w-0">
                <span className="block truncate">{c.label}</span>
                <span className="block text-xs text-ink-4">
                  budget {formatCompactRWF(c.budget)}
                </span>
              </span>
              <span className="text-right tabular-nums">
                − {formatRWF(c.actual)}
              </span>
              <span className="flex justify-end">
                {missing ? (
                  <Chip tone="warning">
                    <AlertTriangleIcon className="size-3" /> No receipt
                  </Chip>
                ) : c.actual === 0 ? (
                  <Chip tone="neutral">Not invoiced</Chip>
                ) : Math.abs(delta) < 0.02 ? (
                  <Chip tone="success">On budget</Chip>
                ) : delta > 0 ? (
                  <Chip tone="danger">▲ {formatPercent(delta)}</Chip>
                ) : (
                  <Chip tone="success">▼ {formatPercent(-delta)}</Chip>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex justify-between rounded-control bg-subtle px-3 py-2 text-sm font-semibold">
        <span>Total costs</span>
        <span className="tabular-nums">{formatRWF(m.spent)}</span>
      </div>
      <div
        className={cn(
          "mt-4 flex items-end justify-between gap-3 rounded-card px-4 py-3",
          m.net >= 0 ? "bg-success-tint" : "bg-danger-tint",
        )}
      >
        <span>
          <span className="block font-semibold">
            {m.net >= 0 ? "Net profit" : "Net loss"}
          </span>
          <span className="block text-xs text-ink-3 tabular-nums">
            {formatRWF(m.totalIncome)} − {formatRWF(m.spent)}
          </span>
        </span>
        <span
          className={cn(
            "text-xl font-semibold tabular-nums md:text-2xl",
            m.net >= 0 ? "text-success" : "text-danger",
          )}
        >
          {formatSignedRWF(m.net)} RWF
        </span>
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-4">
        <ShieldCheckIcon className="mt-px size-3.5 shrink-0" />
        Ticket income includes {formatRWF(r.vat, true)} output VAT (18%, prices
        are VAT-inclusive). Costs are net of VAT. Every line links to its
        tickets, payments and bills.
      </p>
    </Panel>
  );
}

function LessonsPanel({ r, canAdd }: { r: Report; canAdd: boolean }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Panel
      title="Lessons for next time"
      icon={<LightbulbIcon />}
      action={
        canAdd && !adding ? (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <PlusIcon /> Add note
          </Button>
        ) : undefined
      }
    >
      {r.lessons.length ? (
        <ul className="flex flex-col gap-2.5">
          {r.lessons.map((l) => (
            <li key={l.id} className="flex items-start gap-2.5 text-sm">
              <PersonAvatar name={l.author} size="xs" />
              <span className="min-w-0 flex-1">{l.text}</span>
            </li>
          ))}
        </ul>
      ) : !adding ? (
        <p className="py-2 text-sm text-ink-4">
          No lessons yet. What would you do differently next time?
        </p>
      ) : null}
      {adding ? (
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await eventsApi.addLesson(r.event.slug, text);
              notify.success("Lesson saved");
              setText("");
              setAdding(false);
            } catch (err) {
              notify.error("Couldn't save the lesson.", {
                description: errorText(err),
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <Textarea
            aria-label="Lesson"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Book the generator a month ahead."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setAdding(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={busy}
              disabled={text.trim().length < 3}
            >
              Save lesson
            </Button>
          </div>
        </form>
      ) : null}
    </Panel>
  );
}

/** S25 close event & final report. The checklist shows only while completed and not closed. */
export function EventReportPage({ slug }: { slug: string }) {
  const q = useQuery(() => eventsApi.getEventReport(slug), [slug]);
  const canEdit = useCan("events", "edit", { department: "events" });
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState<string>();
  const [remind, setRemind] = useState<string>();
  const r = q.data;

  if (q.error && !r) {
    const code = (q.error as ApiError).code;
    if (code === "forbidden")
      return <NoAccess module="Event reports" title="You don't have access to event reports" />;
    return (
      <ErrorState
        title={
          code === "not-found"
            ? "Event not found. It may have been deleted or the link is wrong."
            : "We couldn't load the report."
        }
        description={errorText(q.error)}
        onRetry={code === "not-found" ? undefined : q.retry}
      />
    );
  }
  if (!r)
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <Skeleton className="h-48 w-full rounded-card" />
        <Skeleton className="h-24 w-full rounded-card" />
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-[520px] rounded-card" />
          <Skeleton className="h-[520px] rounded-card" />
        </div>
      </div>
    );

  const e = r.event;
  const closed = e.status === "closed";
  const ended = eventPhase(e, now()) === "ended";
  const showChecklist = !closed && e.status !== "cancelled";
  const ready = canClose(r.checklist);
  const blockers = r.checklist.filter((i) => i.state === "blocked");
  const done = r.checklist.filter((i) => i.state !== "blocked").length;
  const m = r.money;
  const over = m.costs.filter((c) => c.budget && c.actual > c.budget * 1.1);
  const needsReason = m.net < 0 || over.length > 0;
  const missing = m.costs.flatMap((c) => c.missingReceipts);

  const exportCsv = () => {
    const rows = [
      ...m.income.map((l) => ({
        section: "Income",
        line: l.label,
        budget: "",
        amount: l.amount,
      })),
      ...m.costs.map((c) => ({
        section: "Costs",
        line: c.label,
        budget: c.budget,
        amount: -c.actual,
      })),
      { section: "Net", line: "Net profit", budget: "", amount: m.net },
    ];
    downloadCsv(
      `${e.slug}-report.csv`,
      toCsv(rows, [
        { header: "Section", value: (x) => x.section },
        { header: "Line", value: (x) => x.line },
        { header: "Budget", value: (x) => x.budget },
        { header: "Amount (RWF)", value: (x) => x.amount },
      ]),
    );
    notify.success(`Report exported — ${e.slug}-report.csv`);
  };
  const doClose = async () => {
    setBusy(true);
    try {
      await eventsApi.closeEvent(e.slug, reason || undefined);
      setConfirm(false);
      notify.success("Event closed. Figures are locked.");
    } catch (err) {
      notify.error("Couldn't close the event.", {
        description: errorText(err),
      });
    } finally {
      setBusy(false);
    }
  };
  const closeBtn =
    canEdit && !closed && e.status !== "cancelled" ? (
      ready ? (
        <Button onClick={() => setConfirm(true)}>
          <LockIcon /> Close event
        </Button>
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <span tabIndex={0} className="rounded-control">
              <Button disabled>
                <LockIcon /> Close event
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {blockers.map((b) => b.label).join(" · ")}
          </TooltipContent>
        </Tooltip>
      )
    ) : null;

  const pts = r.pace.points.filter((p) => p.sold !== undefined);
  const step = Math.max(1, Math.ceil(pts.length / 30));
  const kpis = (
    <div className="grid grid-cols-2 overflow-hidden rounded-card border border-line bg-surface md:grid-cols-4 md:divide-x md:divide-divider [&>*:nth-child(n+3)]:max-md:border-t [&>*:nth-child(2n)]:max-md:border-l [&>*]:border-divider">
      <div className="flex items-center gap-3 px-4 py-3">
        <ProgressRing value={r.summary.checkInRate} tone="var(--success)" />
        <div>
          <div className="font-semibold tabular-nums">
            {r.summary.checkedIn.toLocaleString("en-US")} /{" "}
            {r.summary.sold.toLocaleString("en-US")}
          </div>
          <div className="text-xs text-ink-4">
            {formatPercent(r.summary.checkInRate)} checked in of sold
          </div>
        </div>
      </div>
      <div className="px-4 py-3">
        <div className="font-semibold tabular-nums">
          {formatCompactRWF(m.totalIncome)} RWF
        </div>
        <div className="text-xs text-ink-4">Total income</div>
      </div>
      <div className="px-4 py-3">
        <div className="font-semibold tabular-nums">
          {formatCompactRWF(m.spent)} RWF
        </div>
        <div className="text-xs text-ink-4">Total costs</div>
      </div>
      <div
        className={cn(
          "px-4 py-3",
          m.net >= 0 ? "bg-success-tint/60" : "bg-danger-tint/60",
        )}
      >
        <div
          className={cn(
            "font-semibold tabular-nums",
            m.net >= 0 ? "text-success" : "text-danger",
          )}
        >
          {formatSignedRWF(m.net)} RWF
        </div>
        <div className="text-xs text-ink-4">
          {m.net >= 0 ? "Net profit" : "Net loss"}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={cn("flex flex-col gap-5 md:gap-6", closeBtn && "max-md:pb-20")}
    >
      <Link
        href={`/events/${e.slug}`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-ink-3 hover:text-ink print:hidden"
      >
        <ArrowLeftIcon className="size-4" /> Back to {e.name}
      </Link>
      <EventHeader
        d={{
          event: e,
          summary: r.summary,
          alert: undefined,
          team: [],
          organizer: r.organizer,
        }}
        chips={
          showChecklist && e.status === "completed" ? (
            <Chip tone="warning">Closing in progress</Chip>
          ) : closed ? (
            <Chip tone="neutral">
              <LockIcon className="size-3" /> Closed{" "}
              {r.event.closedAt ? formatDate(r.event.closedAt, "short") : ""}
              {r.closedBy ? ` by ${r.closedBy}` : ""}
            </Chip>
          ) : null
        }
        actions={
          <span className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" onClick={() => window.print()}>
              <DownloadIcon /> Download PDF
            </Button>
            <Button variant="outline" onClick={exportCsv}>
              <FileSpreadsheetIcon /> Export
            </Button>
            <span className="max-md:hidden">{closeBtn}</span>
          </span>
        }
        kpis={kpis}
      />
      {!ended && !closed ? (
        <Banner tone="info">
          You can close an event after it ends ({formatDate(e.endsAt, "medium")}
          ,{" "}
          {new Date(e.endsAt).toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Africa/Kigali",
          })}
          ).
        </Banner>
      ) : null}
      {closed ? (
        <Callout tone="info">
          <span className="flex items-center gap-2">
            <LockIcon className="size-4" /> Locked. Figures can&apos;t change.
            Reopening needs the Finance manager&apos;s approval.
            {e.closeReason ? (
              <span className="text-ink-4">Note: {e.closeReason}</span>
            ) : null}
          </span>
        </Callout>
      ) : showChecklist ? (
        <section
          aria-labelledby="close-checklist"
          className={cn(
            "rounded-card border p-4 md:p-5 print:hidden",
            ready
              ? "border-success/30 bg-success-tint/40"
              : "border-warning/30 bg-warning-soft",
          )}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 lg:w-64">
              <h2
                id="close-checklist"
                className="flex items-center gap-2 font-semibold"
              >
                {ready ? (
                  <CheckCircle2Icon className="size-5 text-success" />
                ) : (
                  <AlertTriangleIcon className="size-5 text-warning" />
                )}
                Close this event · {done} of {r.checklist.length} done
              </h2>
              <ProgressBar
                value={done / r.checklist.length}
                tone={ready ? "success" : "warning"}
                className="mt-2"
                label="Close checklist progress"
              />
            </div>
            <p className="text-xs text-ink-3 lg:max-w-56">
              After closing, figures lock and the event moves to Reports.
            </p>
          </div>
          <ul className="mt-4 grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
            {r.checklist.map((i) => (
              <li
                key={i.id}
                className={cn(
                  "flex items-start gap-2 text-[13px]",
                  i.id === "receipts" &&
                    i.state === "blocked" &&
                    "sm:col-span-2",
                )}
              >
                {i.state === "done" ? (
                  <CheckCircle2Icon className="mt-px size-4 shrink-0 text-success" />
                ) : i.state === "warning" ? (
                  <AlertTriangleIcon className="mt-px size-4 shrink-0 text-warning" />
                ) : (
                  <XCircleIcon className="mt-px size-4 shrink-0 text-danger" />
                )}
                <span className="min-w-0 flex-1">
                  {i.href && i.state !== "done" ? (
                    <Link href={i.href} className="font-medium hover:underline">
                      {i.label}
                    </Link>
                  ) : (
                    <span className="font-medium">{i.label}</span>
                  )}
                  <span className="block text-xs text-ink-3">{i.detail}</span>
                  {i.id === "receipts" && i.state === "blocked" && canEdit ? (
                    <span className="mt-1.5 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRemind(missing[0]!.billId)}
                      >
                        Remind
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => setUpload(missing[0]!.billId)}
                      >
                        Upload receipt
                      </Button>
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <ProfitLossStatement r={r} />
        <div className="flex min-w-0 flex-col gap-6">
          <ChartCard
            title="Budget vs actual"
            summary={`Spent ${formatRWF(m.spent, true)} of ${formatRWF(m.budget, true)} budget.`}
          >
            <BarLineChart
              data={m.costs.map((c) => ({
                cat: c.label.split(" ")[0]!,
                Budget: c.budget,
                Actual: c.actual,
              }))}
              xKey="cat"
              height={220}
              series={[
                { key: "Budget", label: "Budget", color: chartColor.muted },
                { key: "Actual", label: "Actual", color: chartColor.brand },
              ]}
            />
          </ChartCard>
          <Panel title="Sales & attendance" icon={<TrendingUpIcon />}>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem] xl:grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_14rem]">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap gap-2">
                  <Chip tone="warning">
                    Final {r.summary.checkedIn.toLocaleString("en-US")} /{" "}
                    {r.summary.sold.toLocaleString("en-US")} (
                    {formatPercent(r.summary.checkInRate)})
                  </Chip>
                </div>
                <TrendChart
                  data={pts
                    .filter((_, k) => k % step === 0 || k === pts.length - 1)
                    .map((p) => ({
                      day: new Date(`${p.date}T12:00:00Z`).toLocaleDateString(
                        "en-GB",
                        { day: "2-digit", month: "short", timeZone: "UTC" },
                      ),
                      "Tickets sold": p.sold!,
                    }))}
                  xKey="day"
                  height={200}
                  series={[
                    {
                      key: "Tickets sold",
                      label: "Tickets sold",
                      color: chartColor.brand,
                    },
                  ]}
                  target={{
                    value: r.summary.checkedIn,
                    label: `Checked in ${r.summary.checkedIn}`,
                  }}
                />
              </div>
              <div>
                <h3 className="mb-2 text-[13px] font-semibold">By channel</h3>
                <ChannelBreakdown rows={r.channels} showAmount={false} />
              </div>
            </div>
          </Panel>
          <LessonsPanel r={r} canAdd={!closed || canEdit} />
        </div>
      </div>
      {closeBtn ? (
        <div className="fixed inset-x-0 bottom-(--bottom-nav) z-30 flex border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden [&_button]:w-full [&>*]:flex-1">
          {closeBtn}
        </div>
      ) : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Close ${e.name}?`}
        description={`Figures lock and the event moves to Reports. ${m.net >= 0 ? "Net profit" : "Net loss"} ${formatSignedRWF(m.net)} RWF. Reopening requires Finance manager approval.`}
        confirmLabel="Close event"
        loading={busy}
        onConfirm={() => void doClose()}
      >
        {needsReason ? (
          <FormField
            label={
              m.net < 0
                ? "Why did the event make a loss?"
                : `Why ${over.map((c) => c.label.toLowerCase()).join(", ")} went over budget by more than 10%`
            }
            htmlFor="close-reason"
            required
            helper="Kept with the report for Finance and the auditor."
          >
            <Textarea
              id="close-reason"
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
            />
          </FormField>
        ) : null}
      </ConfirmDialog>
      <UploadModal
        open={Boolean(upload)}
        onOpenChange={(o) => !o && setUpload(undefined)}
        title="Upload receipt"
        description="PDF or photo of the supplier's receipt."
        accept="application/pdf,image/*"
        onUpload={async (f) => {
          await eventsApi.attachReceipt(upload!, f.name, f.size);
          const left = r.checklist.filter(
            (i) => i.state === "blocked" && i.id !== "receipts",
          ).length;
          notify.success(
            `Receipt attached. Checklist ${r.checklist.length - left} of ${r.checklist.length} done.`,
          );
          setUpload(undefined);
        }}
      />
      {remind ? (
        <ReceiptReminderModal
          billId={remind}
          onClose={() => setRemind(undefined)}
        />
      ) : null}
    </div>
  );
}
