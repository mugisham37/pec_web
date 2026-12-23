"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  BanknoteIcon,
  CircleDollarSignIcon,
  FileTextIcon,
  GiftIcon,
  HistoryIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  ReceiptIcon,
  SendIcon,
  TicketIcon,
  TrendingUpIcon,
  Undo2Icon,
  UploadIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal } from "@/components/blocks/overlays";
import { EmptyState } from "@/components/blocks/states";
import { ActivityTimeline } from "@/components/blocks/timeline";
import { ChartCard, TrendChart } from "@/components/charts";
import { PanelBoundary } from "@/components/sections/scaffold/overview-page";
import { ListToolbar } from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { UploadModal } from "@/components/sections/shared/files";
import { TaskList } from "@/components/sections/shared/lists";
import { METHOD_LABEL } from "@/components/sections/shared/payments";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { MoneyRow, PersonCell, TotalRow } from "@/components/ui/rows";
import { Textarea } from "@/components/ui/textarea";
import { eventsApi, useQuery } from "@/data/api";
import { everyPage, useCursorList } from "@/hooks/use-cursor-list";
import type { AttendeeRow, EventDetail, SaleRow } from "@/data/api/events";
import { addDays, today } from "@/data/clock";
import { CHANNEL_LABEL } from "@/data/selectors";
import type { TicketType } from "@/domain/events";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import {
  formatDate,
  formatRelative,
  formatRWF,
  formatSignedRWF,
} from "@/lib/format";
import { now } from "@/data/clock";
import { cn } from "@/lib/utils";
import { parseAsArrayOf, parseAsString, useQueryStates } from "@/lib/url-state";
import { useEventDetail } from "./event-detail";
import { BudgetVsActualList, categoryColor, DocumentIcon } from "./parts";
import { ReceiptReminderModal } from "./report";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { linkEventBill, listLinkableBills, resendTicketSms, unlinkEventBill } from "@/data/remote/events";

const shortDate = (d: string) =>
  new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });

/** "12 left" / "On sale" / "Ended" / "Paused" / "Sold out" for one category. */
function categoryState(
  t: TicketType,
  sold: number,
): { label: string; tone: "success" | "warning" | "neutral" | "danger" } {
  const left = t.quantity - sold;
  if (t.paused) return { label: "Paused", tone: "neutral" };
  if (left <= 0) return { label: "Sold out", tone: "danger" };
  if (today() > t.salesEnd) return { label: "Ended", tone: "neutral" };
  if (today() < t.salesStart)
    return { label: `Opens ${shortDate(t.salesStart)}`, tone: "neutral" };
  if (left <= Math.max(15, t.quantity * 0.1))
    return { label: `${left} left`, tone: "warning" };
  return { label: "On sale", tone: "success" };
}

function AddQuantityModal({
  t,
  onClose,
}: {
  t: TicketType;
  onClose: () => void;
}) {
  const [n, setN] = useState("50");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Add ${t.name} tickets`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await eventsApi.addCategoryQuantity(t.id, Number(n));
                notify.success(`${t.name} now has ${r.quantity} tickets.`);
                onClose();
              } catch (e) {
                notify.error("Couldn't add tickets.", {
                  description: errorText(e),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            Add tickets
          </Button>
        </>
      }
    >
      <FormField
        label="How many more"
        htmlFor="add-qty"
        helper={`Now ${t.quantity}. The venue capacity still applies.`}
      >
        <Input
          id="add-qty"
          inputMode="numeric"
          value={n}
          onChange={(e) => setN(e.target.value.replace(/\D/g, ""))}
        />
      </FormField>
    </Modal>
  );
}

/** Ticket categories with sold bar, revenue and state; menu: pause, add quantity, comps. Used by Overview and Tickets tabs. */
export function TicketCategoryTable({
  d,
  readOnly,
  compact,
}: {
  d: EventDetail;
  readOnly?: boolean;
  compact?: boolean;
}) {
  const { base } = useEventDetail();
  const router = useRouter();
  const [adding, setAdding] = useState<TicketType>();
  const s = d.summary;
  if (!s.byType.length)
    return (
      <EmptyState
        icon={<TicketIcon />}
        title="No ticket categories yet."
        action={
          !readOnly ? (
            <Button asChild>
              <Link href={`${base}/setup/tickets`}>Add categories</Link>
            </Button>
          ) : undefined
        }
      />
    );
  return (
    <div className="flex flex-col">
      <ul className="divide-y divide-divider">
        {s.byType.map((b, i) => {
          const t = b.ticketType;
          const st = categoryState(t, b.sold);
          const live =
            d.event.status !== "closed" && d.event.status !== "cancelled";
          return (
            <li
              key={t.id}
              className="grid grid-cols-[4px_minmax(0,1fr)_auto] gap-x-3 gap-y-2 py-3 md:grid-cols-[4px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_auto_2rem] md:items-center"
            >
              <span
                className="row-span-2 h-full w-1 rounded-full md:row-span-1"
                style={{ background: categoryColor(i) }}
                aria-hidden
              />
              <span className="min-w-0">
                <span className="block truncate font-medium">{t.name}</span>
                <span className="block truncate text-xs text-ink-4">
                  {t.perks ?? t.description ?? "General admission"}
                </span>
              </span>
              <span className="text-sm max-md:hidden">
                <span className="block font-semibold tabular-nums">
                  {formatRWF(t.price, true)}
                </span>
                <span className="block text-xs text-ink-4">
                  Sales {shortDate(t.salesStart)} – {shortDate(t.salesEnd)}
                  {today() > t.salesEnd ? " · Ended" : ""}
                </span>
              </span>
              <span className="flex flex-col gap-1 max-md:col-start-2 max-md:row-start-2">
                <span className="text-xs tabular-nums">
                  <strong className="text-sm">{b.sold}</strong> / {t.quantity}
                  <span className="text-ink-4 md:hidden">
                    {" "}
                    · {formatRWF(t.price, true)}
                  </span>
                </span>
                <span className="block h-1.5 rounded-full bg-sunken">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (b.sold / t.quantity) * 100)}%`,
                      background: categoryColor(i),
                    }}
                  />
                </span>
              </span>
              <span className="text-right text-sm font-semibold tabular-nums max-md:hidden">
                {formatRWF(b.revenue)}
              </span>
              <span className="max-md:col-start-3 max-md:row-start-1 max-md:justify-self-end">
                <Chip tone={st.tone}>{st.label}</Chip>
              </span>
              {!readOnly && live ? (
                <span className="max-md:col-start-3 max-md:row-start-2 max-md:justify-self-end">
                  <ActionMenu
                    label={`Actions for ${t.name}`}
                    items={[
                      {
                        label: "Edit category",
                        icon: <TicketIcon />,
                        onSelect: () =>
                          router.push(`${base}/setup/tickets`),
                      },
                      {
                        label: t.paused ? "Resume sales" : "Pause sales",
                        icon: t.paused ? <PlayIcon /> : <PauseIcon />,
                        onSelect: () =>
                          void eventsApi
                            .setCategoryPaused(t.id, !t.paused)
                            .then(
                              () =>
                                toastUndo(
                                  `${t.name} sales ${t.paused ? "resumed" : "paused"}`,
                                  () =>
                                    eventsApi.setCategoryPaused(
                                      t.id,
                                      Boolean(t.paused),
                                    ),
                                ),
                              (e) =>
                                notify.error("Couldn't change sales.", {
                                  description: errorText(e),
                                }),
                            ),
                      },
                      {
                        label: "Add quantity",
                        icon: <PlusIcon />,
                        onSelect: () => setAdding(t),
                      },
                      ...(d.event.status === "on-sale"
                        ? [
                            {
                              label: "Issue complimentary",
                              icon: <GiftIcon />,
                              onSelect: () =>
                                router.push(`/events/sell?event=${d.event.slug}&category=${t.id}&comp=1`),
                            },
                          ]
                        : []),
                    ]}
                  />
                </span>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ul>
      {!compact ? null : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3 text-[13px] text-ink-3">
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              <GiftIcon className="mr-1 inline size-3.5" />
              Complimentary <strong className="text-ink">{s.comps}</strong>
            </span>
            <span>
              <Undo2Icon className="mr-1 inline size-3.5" />
              Refunded <strong className="text-ink">{s.refunded}</strong>
            </span>
            <span>
              <BanknoteIcon className="mr-1 inline size-3.5" />
              Awaiting payment <strong className="text-ink">{s.pending}</strong>
            </span>
          </span>
          <Link
            href={`${base}/tickets`}
            className="font-medium text-brand-ink hover:underline"
          >
            Manage tickets →
          </Link>
        </div>
      )}
      {adding ? (
        <AddQuantityModal t={adding} onClose={() => setAdding(undefined)} />
      ) : null}
    </div>
  );
}

/** Income, costs vs budget and forecast profit (S22 Money panel). */
export function EventMoneyPanel({
  d,
  linkTo,
}: {
  d: EventDetail;
  linkTo?: string;
}) {
  const m = d.money;
  const f = m.forecast;
  return (
    <Panel
      title="Money"
      icon={<WalletIcon />}
      action={
        linkTo ? (
          <Link
            href={linkTo}
            className="text-[13px] font-medium text-brand-ink hover:underline"
          >
            Budget & costs →
          </Link>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-1">
        {m.income.map((l) => (
          <MoneyRow key={l.key} label={l.label} amount={l.amount} />
        ))}
        <TotalRow label="Total income" amount={m.totalIncome} unit />
      </div>
      <h3 className="mt-4 mb-2 text-[13px] font-semibold">Costs vs budget</h3>
      <BudgetVsActualList
        lines={m.costs.map((c) => ({
          label: c.label,
          budget: c.budget,
          actual: c.actual,
        }))}
      />
      <div className="mt-3 flex flex-col gap-1">
        <MoneyRow
          label="Spent"
          amount={m.spent}
          hint={`of ${formatRWF(m.budget)} budget`}
          strong
        />
      </div>
      <div
        className={cn(
          "mt-3 flex items-center justify-between rounded-control px-3 py-2.5",
          (f.isForecast ? f.profit : m.net) >= 0
            ? "bg-success-tint"
            : "bg-danger-tint",
        )}
      >
        <span className="text-sm font-semibold">
          {f.isForecast ? "Forecast profit" : "Profit"}
        </span>
        <span
          className={cn(
            "font-semibold tabular-nums",
            (f.isForecast ? f.profit : m.net) >= 0
              ? "text-success"
              : "text-danger",
          )}
        >
          {formatSignedRWF(f.isForecast ? f.profit : m.net)} RWF
        </span>
      </div>
      {f.isForecast ? (
        <p className="mt-1.5 text-xs text-ink-4">
          Forecast = income so far + projected ticket sales − the larger of
          budget and spend.
        </p>
      ) : null}
    </Panel>
  );
}

function SalesPaceChart({ d }: { d: EventDetail }) {
  const p = d.pace;
  const pts = p.points.filter(
    (_, i, a) =>
      a.length <= 40 ||
      i % Math.ceil(a.length / 40) === 0 ||
      i === a.length - 1,
  );
  const pct = p.capacity ? Math.round((p.projected / p.capacity) * 100) : 0;
  return (
    <ChartCard
      title="Sales pace"
      summary={`${p.sold} sold, projected ${p.projected} of ${p.capacity}.`}
      action={
        d.event.status === "on-sale" ? (
          <Chip tone={pct >= 90 ? "success" : "warning"}>
            Projected {p.projected} / {p.capacity} · {pct}%
          </Chip>
        ) : (
          <Chip tone="neutral">
            Final {p.sold} / {p.capacity}
          </Chip>
        )
      }
    >
      <TrendChart
        data={pts.map((x) => ({
          day: shortDate(x.date),
          "Tickets sold": x.sold ?? null,
          Projected: x.projected ?? null,
        }))}
        xKey="day"
        height={220}
        target={{ value: p.capacity, label: `Capacity ${p.capacity}` }}
        series={[
          { key: "Tickets sold", label: "Tickets sold", color: "var(--viz-1)" },
          { key: "Projected", label: "Projected", color: "var(--viz-1)", dashed: true },
        ]}
      />
    </ChartCard>
  );
}

function useTaskToggle() {
  return (id: string, done: boolean) =>
    eventsApi.setTaskDone(id, done).then(
      (t) =>
        toastUndo(done ? "Task completed" : "Task reopened", () =>
          eventsApi.setTaskDone(t.id, !done),
        ),
      (e) =>
        notify.error("Couldn't update the task.", {
          description: errorText(e),
        }),
    );
}

function AddTaskInline({
  eventId,
  team,
}: {
  eventId: string;
  team: EventDetail["team"];
}) {
  const { user } = useSession();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(addDays(today(), 3));
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      await eventsApi.createTask({
        eventId,
        title,
        due,
        assigneeId: team[0]?.id ?? user!.id,
      });
      setTitle("");
      notify.success(`Task added: ${title.trim()}`);
    } catch (e) {
      notify.error("Couldn't add the task.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <FormField
        label="New task"
        htmlFor="new-task"
        className="min-w-48 flex-1"
      >
        <Input
          id="new-task"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Confirm sound & stage supplier"
        />
      </FormField>
      <FormField label="Due" htmlFor="new-task-due" className="w-40">
        <IsoDatePicker id="new-task-due" value={due} onChange={setDue} />
      </FormField>
      <Button
        type="submit"
        variant="outline"
        loading={busy}
        disabled={title.trim().length < 3}
      >
        <PlusIcon /> Add task
      </Button>
    </form>
  );
}

export function EventOverviewTab() {
  const { d, base, canMoney, canEdit } = useEventDetail();
  const toggle = useTaskToggle();
  const done = d.tasks.filter((t) => t.doneAt).length;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Panel title="Ticket categories" icon={<TicketIcon />}>
          <TicketCategoryTable d={d} compact readOnly={!canEdit} />
        </Panel>
        <SalesPaceChart d={d} />
      </div>
      <div className="flex min-w-0 flex-col gap-6 md:max-xl:grid md:max-xl:grid-cols-2">
        {canMoney ? (
          <div className="md:max-xl:col-span-2">
            <EventMoneyPanel d={d} linkTo={`${base}/budget`} />
          </div>
        ) : null}
        <TaskList
          title={`Planning tasks · ${done} of ${d.tasks.length} done`}
          tasks={d.tasks.map((t) => ({
            id: t.id,
            title: t.title,
            due: t.due,
            done: Boolean(t.doneAt),
            assignee: d.team.find((u) => u.id === t.assigneeId)?.name,
          }))}
          onToggle={canEdit ? toggle : undefined}
          action={
            <Link
              href={`${base}/tasks`}
              className="text-[13px] font-medium text-brand-ink hover:underline"
            >
              All tasks →
            </Link>
          }
        />
        <Panel
          title={`Documents (${d.documents.length})`}
          icon={<FileTextIcon />}
          action={
            <Link
              href={`${base}/documents`}
              className="text-[13px] font-medium text-brand-ink hover:underline"
            >
              All documents →
            </Link>
          }
        >
          {d.documents.length ? (
            <ul className="divide-y divide-divider">
              {d.documents.slice(0, 4).map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center gap-2.5 py-2 text-[13px]"
                >
                  <DocumentIcon name={doc.name} />
                  <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                  <span className="text-xs text-ink-4">
                    {formatDate(doc.uploadedAt, "short")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-3 text-sm text-ink-4">
              Drop venue agreement, permits, quotes in Documents.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}

export function EventTicketsTab() {
  const { d, base, canEdit } = useEventDetail();
  return (
    <Panel
      title="Ticket categories"
      icon={<TicketIcon />}
      action={
        canEdit && d.event.status !== "closed" ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`${base}/setup/tickets`}>Edit categories</Link>
          </Button>
        ) : undefined
      }
    >
      <TicketCategoryTable d={d} compact readOnly={!canEdit} />
    </Panel>
  );
}

const saleCol = createColumnHelper<typeof dataTableFeatures, SaleRow>();
function RefundModal({ row, onClose }: { row: SaleRow; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Refund ${row.sale.orderRef ?? row.sale.ref}`}
      description={`${row.sale.qty} × ${row.ticketType.name} for ${row.sale.buyerName} · ${formatRWF(row.sale.total, true)}. ${row.sale.total > 200_000 ? "Above 200,000 RWF this goes to Finance for approval." : "The tickets stop working at the door."}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep the order
          </Button>
          <Button
            variant="destructive"
            loading={busy}
            disabled={reason.trim().length < 3}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await eventsApi.refundSale(row.sale.id, reason);
                notify.success(
                  r.approval
                    ? "Refund sent to Finance for approval."
                    : `Refunded ${formatRWF(row.sale.total, true)} to ${row.sale.buyerName}.`,
                );
                onClose();
              } catch (e) {
                notify.error("Couldn't refund the order.", {
                  description: errorText(e),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            Refund
          </Button>
        </>
      }
    >
      <FormField label="Reason" htmlFor="refund-reason" required>
        <Textarea
          id="refund-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Buyer can't attend"
        />
      </FormField>
    </Modal>
  );
}
function MarkPaidModal({
  row,
  onClose,
}: {
  row: SaleRow;
  onClose: () => void;
}) {
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Record bank transfer"
      description={`${row.sale.buyerName} · ${formatRWF(row.sale.total, true)} for ${row.sale.qty} × ${row.ticketType.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await eventsApi.markSalePaid(row.sale.id, ref);
                notify.success(
                  `Payment of ${formatRWF(row.sale.total, true)} recorded for ${row.sale.buyerName}.`,
                );
                onClose();
              } catch (e) {
                notify.error("Couldn't record the payment.", {
                  description: errorText(e),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            Record payment
          </Button>
        </>
      }
    >
      <FormField label="Bank reference" htmlFor="bank-ref" required>
        <Input
          id="bank-ref"
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          placeholder="FT26355XK2"
        />
      </FormField>
    </Modal>
  );
}

const SALES_SPEC = {
  q: { ...parseAsString, default: "" },
  channel: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  status: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
};
export function EventSalesTab() {
  const { d, canEdit } = useEventDetail();
  const router = useRouter();
  const [q, setQ] = useQueryStates(SALES_SPEC);
  const filters = { q: q.q.trim() || undefined, channel: q.channel.join(",") || undefined, status: q.status.join(",") || undefined };
  const fetchSales = (p: Parameters<typeof eventsApi.pageEventSales>[1]) => eventsApi.pageEventSales(d.event.slug, p);
  const sales = useCursorList(fetchSales, filters, 25);
  const [refund, setRefund] = useState<SaleRow>();
  const [paid, setPaid] = useState<SaleRow>();
  const columns = saleCol.columns([
    saleCol.accessor((r) => r.sale.orderRef ?? r.sale.ref, {
      id: "ref",
      header: "Order",
      cell: (c) => <MonoRef value={c.getValue()} />,
    }),
    saleCol.accessor((r) => r.sale.buyerName, {
      id: "buyer",
      header: "Buyer",
      cell: (c) => (
        <PersonCell name={c.getValue()} meta={c.row.original.sale.buyerPhone} />
      ),
    }),
    saleCol.accessor((r) => r.ticketType.name, {
      id: "cat",
      header: "Category",
      enableSorting: false,
      cell: (c) => `${c.row.original.sale.qty} × ${c.getValue()}`,
    }),
    saleCol.accessor((r) => r.sale.channel, {
      id: "channel",
      header: "Channel",
      enableSorting: false,
      cell: (c) => CHANNEL_LABEL[c.getValue()],
      meta: { hideBelow: "lg" },
    }),
    saleCol.accessor((r) => r.sale.method, {
      id: "method",
      header: "Paid by",
      enableSorting: false,
      cell: (c) =>
        c.row.original.sale.channel === "comp"
          ? "—"
          : METHOD_LABEL[c.getValue()],
      meta: { hideBelow: "xl" },
    }),
    saleCol.accessor((r) => r.seller, {
      id: "seller",
      header: "Sold by",
      enableSorting: false,
      cell: (c) => c.getValue() ?? "Online",
      meta: { hideBelow: "xl" },
    }),
    saleCol.accessor((r) => r.sale.soldAt, {
      id: "soldAt",
      header: "When",
      cell: (c) => formatDate(c.getValue(), "medium"),
      meta: { hideBelow: "md" },
    }),
    saleCol.accessor((r) => r.sale.status, {
      id: "status",
      header: "Status",
      enableSorting: false,
      cell: (c) => (
        <Chip
          tone={
            c.getValue() === "paid"
              ? "success"
              : c.getValue() === "pending"
                ? "warning"
                : "neutral"
          }
        >
          {c.getValue() === "paid"
            ? "Paid"
            : c.getValue() === "pending"
              ? "Awaiting transfer"
              : "Refunded"}
        </Chip>
      ),
    }),
    saleCol.accessor((r) => r.sale.total, {
      id: "total",
      header: "Amount",
      cell: (c) => (
        <span className="font-semibold">{formatRWF(c.getValue())}</span>
      ),
      meta: {
        numeric: true,
        footer: formatRWF(sales.data?.paidTotal ?? 0),
      },
    }),
    saleCol.display({
      id: "menu",
      header: "",
      cell: (c) => {
        const r = c.row.original;
        const items = [
          {
            label: "Open receipt",
            icon: <ReceiptIcon />,
            onSelect: () =>
              router.push(`/events/sell/receipt/${r.sale.orderRef ?? r.sale.ref}`),
          },
          ...(canEdit && r.sale.status === "pending"
            ? [
                {
                  label: "Record bank transfer",
                  icon: <BanknoteIcon />,
                  onSelect: () => setPaid(r),
                },
              ]
            : []),
          ...(canEdit &&
          r.sale.status === "paid" &&
          r.sale.channel !== "comp" &&
          d.event.status !== "closed"
            ? [
                "separator" as const,
                {
                  label: "Refund order",
                  icon: <Undo2Icon />,
                  danger: true,
                  onSelect: () => setRefund(r),
                },
              ]
            : []),
        ];
        return (
          <span onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={items} label={`Actions for ${r.sale.ref}`} />
          </span>
        );
      },
      meta: { className: "w-10" },
    }),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar
        search={{
          value: q.q,
          onChange: (v) => setQ({ q: v }),
          placeholder: "Search order, buyer, phone or reference",
        }}
        filters={[
          {
            key: "channel",
            label: "Channel",
            value: q.channel,
            onChange: (channel) => setQ({ channel }),
            options: Object.entries(CHANNEL_LABEL).map(([value, label]) => ({
              value,
              label,
            })),
          },
          {
            key: "status",
            label: "Status",
            value: q.status,
            onChange: (status) => setQ({ status }),
            options: [
              { value: "paid", label: "Paid" },
              { value: "pending", label: "Awaiting transfer" },
              { value: "refunded", label: "Refunded" },
            ],
          },
        ]}
        exportMenu={
          <ExportMenu
            title={`${d.event.name} sales`}
            module="events"
            noun="orders"
            rows={() => everyPage(fetchSales, filters)}
            count={sales.total}
            columns={[
              { header: "Order", value: (r) => r.sale.orderRef ?? r.sale.ref },
              { header: "Buyer", value: (r) => r.sale.buyerName },
              { header: "Category", value: (r) => r.ticketType.name },
              { header: "Qty", value: (r) => r.sale.qty },
              {
                header: "Channel",
                value: (r) => CHANNEL_LABEL[r.sale.channel],
              },
              { header: "Status", value: (r) => r.sale.status },
              { header: "Amount", value: (r) => r.sale.total },
              { header: "Sold at", value: (r) => r.sale.soldAt },
            ]}
          />
        }
        resultCount={sales.total}
        noun="orders"
      />
      <DataTable
        views="ticket-sales"
        exportName="Ticket sales"
        {...sales.table}
        columns={columns}
        getRowId={(r) => r.sale.id}
        showFooter
        caption="Ticket orders"
        empty={
          sales.error
            ? `Couldn't load sales. ${errorText(sales.error)}`
            : "No orders match."
        }
        mobileCard={(r) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate font-medium">{r.sale.buyerName}</div>
              <div className="text-xs text-ink-4">
                {r.sale.qty} × {r.ticketType.name} ·{" "}
                {CHANNEL_LABEL[r.sale.channel]}
              </div>
              <div className="text-xs text-ink-4">
                {formatDate(r.sale.soldAt, "medium")}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="font-semibold tabular-nums">
                {formatRWF(r.sale.total)}
              </span>
              <Chip
                tone={
                  r.sale.status === "paid"
                    ? "success"
                    : r.sale.status === "pending"
                      ? "warning"
                      : "neutral"
                }
              >
                {r.sale.status === "paid"
                  ? "Paid"
                  : r.sale.status === "pending"
                    ? "Awaiting transfer"
                    : "Refunded"}
              </Chip>
            </div>
          </div>
        )}
      />
      {refund ? (
        <RefundModal row={refund} onClose={() => setRefund(undefined)} />
      ) : null}
      {paid ? (
        <MarkPaidModal row={paid} onClose={() => setPaid(undefined)} />
      ) : null}
    </div>
  );
}

const attCol = createColumnHelper<typeof dataTableFeatures, AttendeeRow>();
const ATT_SPEC = {
  q: { ...parseAsString, default: "" },
  state: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
};
export function EventAttendeesTab() {
  const { d } = useEventDetail();
  const [q, setQ] = useQueryStates(ATT_SPEC);
  const filters = { q: q.q.trim() || undefined, state: q.state.join(",") || undefined };
  const list = useCursorList((p: Parameters<typeof eventsApi.pageAttendees>[1]) => eventsApi.pageAttendees(d.event.slug, p), filters, 25);
  const stateOf = (r: AttendeeRow) =>
    r.checkIn
      ? "in"
      : r.sale.status === "pending"
        ? "unpaid"
        : r.ticket.status === "valid"
          ? "not-in"
          : r.ticket.status;
  const label: Record<
    string,
    [string, "success" | "neutral" | "warning" | "danger"]
  > = {
    in: ["Checked in", "success"],
    "not-in": ["Not arrived", "neutral"],
    unpaid: ["Unpaid", "warning"],
    refunded: ["Refunded", "danger"],
    cancelled: ["Cancelled", "danger"],
    used: ["Checked in", "success"],
  };
  // Queues a real SMS for the whole order.
  const resend = async (r: AttendeeRow) => {
    try {
      await resendTicketSms(r.sale.orderRef ?? r.sale.ref);
      notify.success(`Ticket ${r.ticket.code} sent to ${r.sale.buyerPhone}`);
    } catch (e) {
      notify.error("Couldn't resend the SMS.", { description: errorText(e) });
    }
  };
  const columns = attCol.columns([
    attCol.accessor((r) => r.ticket.holder, {
      id: "holder",
      header: "Holder",
      cell: (c) => (
        <PersonCell name={c.getValue()} meta={c.row.original.sale.buyerPhone} />
      ),
    }),
    attCol.accessor((r) => r.ticket.code, {
      id: "code",
      header: "Ticket",
      cell: (c) => <MonoRef value={c.getValue()} />,
    }),
    attCol.accessor((r) => r.ticketType.name, {
      id: "cat",
      enableSorting: false,
      header: "Category",
      meta: { hideBelow: "md" },
    }),
    attCol.accessor((r) => stateOf(r), {
      id: "state",
      enableSorting: false,
      header: "Status",
      cell: (c) => (
        <Chip tone={label[c.getValue()]![1]}>{label[c.getValue()]![0]}</Chip>
      ),
    }),
    attCol.accessor((r) => r.checkIn?.at ?? "", {
      id: "at",
      enableSorting: false,
      header: "Checked in",
      cell: (c) =>
        c.row.original.checkIn
          ? `${formatDate(c.getValue(), "time")} · ${c.row.original.checkIn.gate}`
          : "—",
      meta: { hideBelow: "lg" },
    }),
    attCol.display({
      id: "menu",
      header: "",
      cell: (c) => (
        <ActionMenu
          label={`Actions for ${c.row.original.ticket.code}`}
          items={[
            {
              label: "Resend ticket SMS",
              icon: <SendIcon />,
              disabled: !c.row.original.sale.buyerPhone,
              onSelect: () => void resend(c.row.original),
            },
          ]}
        />
      ),
      meta: { className: "w-10" },
    }),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar
        search={{
          value: q.q,
          onChange: (v) => setQ({ q: v }),
          placeholder: "Search name, phone or ticket code",
        }}
        filters={[
          {
            key: "state",
            label: "Status",
            value: q.state,
            onChange: (state) => setQ({ state }),
            options: [
              { value: "in", label: "Checked in" },
              { value: "not-in", label: "Not arrived" },
              { value: "unpaid", label: "Unpaid" },
              { value: "refunded", label: "Refunded" },
              { value: "cancelled", label: "Cancelled" },
            ],
          },
        ]}
        resultCount={list.total}
        noun={`tickets · ${list.data?.checkedIn ?? 0} checked in`}
      />
      <DataTable
        views="attendees"
        exportName="Attendees"
        {...list.table}
        columns={columns}
        getRowId={(r) => r.ticket.id}
        caption="Attendees"
        empty="No tickets match."
        mobileCard={(r) => (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate font-medium">{r.ticket.holder}</div>
              <div className="font-mono text-xs text-ink-4">
                {r.ticket.code} · {r.ticketType.name}
              </div>
            </div>
            <Chip tone={label[stateOf(r)]![1]}>{label[stateOf(r)]![0]}</Chip>
          </div>
        )}
      />
    </div>
  );
}

function UnlinkBill({ slug, billId, billRef }: { slug: string; billId: string; billRef: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={`Unlink bill ${billRef}`}
      onClick={() =>
        void unlinkEventBill(slug, billId).then(
          () => notify.success(`${billRef} unlinked.`),
          (e) => notify.error("Couldn't unlink.", { description: errorText(e) }),
        )
      }
    >
      Unlink
    </Button>
  );
}

/** Api mode: tie an Events-department bill to this event so it counts in the budget actuals. */
function LinkBill({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const bills = useQuery(() => (open ? listLinkableBills(slug, q) : Promise.resolve([])), [open, slug, q]);
  const link = async (id: string, ref: string) => {
    try {
      await linkEventBill(slug, id, category || undefined);
      notify.success(`${ref} linked.`);
    } catch (e) {
      notify.error("Couldn't link the bill.", { description: errorText(e) });
    }
  };
  return (
    <>
      <Button size="sm" variant="outline" className="mt-2" onClick={() => setOpen(true)}>
        Link a bill
      </Button>
      {open ? (
        <Modal open onOpenChange={setOpen} title="Link a supplier bill">
          <div className="flex flex-col gap-3">
            <Input aria-label="Search bills" placeholder="Search supplier, ref or description" value={q} onChange={(e) => setQ(e.target.value)} />
            <SimpleSelect
              aria-label="Budget category"
              value={category || "auto"}
              onChange={(v) => setCategory(v === "auto" ? "" : v)}
              options={[{ value: "auto", label: "Budget category: auto" }, ...eventsApi.BUDGET_CATEGORIES.map((c) => ({ value: c as string, label: eventsApi.BUDGET_LABEL[c] }))]}
            />
            <ul className="divide-y divide-divider">
              {bills.data?.map((b) => (
                <li key={b.id} className="flex items-center gap-3 py-2 text-sm">
                  <MonoRef value={b.ref} />
                  <span className="min-w-0 flex-1 truncate">{b.supplierName}</span>
                  <span className="tabular-nums">{formatRWF(b.net)}</span>
                  <Button size="sm" variant="outline" onClick={() => void link(b.id, b.ref)}>
                    Link
                  </Button>
                </li>
              ))}
            </ul>
            {bills.data?.length === 0 ? <p className="text-sm text-ink-4">No unlinked event bills found.</p> : null}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

export function EventBudgetTab() {
  const { d, canEdit } = useEventDetail();
  const [upload, setUpload] = useState<string>();
  const [remind, setRemind] = useState<string>();
  const m = d.money;
  const missing = m.costs.flatMap((c) =>
    c.missingReceipts.map((x) => ({ ...x, label: c.label })),
  );
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Panel title="Costs by category" icon={<CircleDollarSignIcon />}>
          <ul className="divide-y divide-divider">
            {m.costs.map((c) => {
              const over = c.budget > 0 && c.actual > c.budget;
              return (
                <li key={c.category} className="flex flex-col gap-1.5 py-3">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{c.label}</span>
                    <span className="tabular-nums">
                      <span
                        className={cn("font-semibold", over && "text-danger")}
                      >
                        {formatRWF(c.actual)}
                      </span>
                      <span className="text-ink-4">
                        {" "}
                        / {formatRWF(c.budget)}
                      </span>
                    </span>
                  </div>
                  <ProgressBar
                    value={c.budget ? c.actual / c.budget : 0}
                    autoTone
                    label={`${c.label} spent`}
                  />
                  <div className="flex flex-wrap gap-2 text-xs text-ink-4">
                    {c.actual === 0 ? <span>Not yet invoiced</span> : null}
                    {c.pending ? (
                      <Chip tone="warning">
                        {formatRWF(c.pending)} waiting for approval
                      </Chip>
                    ) : null}
                    {c.missingReceipts.map((r) => (
                      <Chip key={r.billId} tone="danger">
                        Receipt missing · {r.vendor}
                      </Chip>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Supplier bills" icon={<ReceiptIcon />}>
          {d.bills.length ? (
            <ul className="divide-y divide-divider">
              {d.bills.map((b) => (
                <li
                  key={b.id}
                  className="flex items-center gap-3 py-2.5 text-sm"
                >
                  <MonoRef value={b.ref} />
                  <span className="min-w-0 flex-1 truncate">
                    {b.supplierName}{" "}
                    <span className="text-ink-4">
                      · {b.description.split(" – ")[0]}
                    </span>
                  </span>
                  <Chip
                    tone={
                      b.status === "paid"
                        ? "success"
                        : b.status === "pending-approval"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {b.status === "pending-approval"
                      ? "Waiting approval"
                      : b.status === "paid"
                        ? "Paid"
                        : "Approved"}
                  </Chip>
                  <span className="w-28 text-right font-semibold tabular-nums">
                    {formatRWF(b.net)}
                  </span>
                  {canEdit ? <UnlinkBill slug={d.event.slug} billId={b.id} billRef={b.ref} /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-3 text-sm text-ink-4">
              No bills linked yet. Costs appear here when Finance records
              supplier bills for this event.
            </p>
          )}
          {canEdit ? <LinkBill slug={d.event.slug} /> : null}
        </Panel>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <EventMoneyPanel d={d} />
        <Panel title="Other income" icon={<TrendingUpIcon />}>
          {(d.event.otherIncome ?? []).length ? (
            <ul className="divide-y divide-divider">
              {d.event.otherIncome!.map((o) => (
                <li
                  key={o.id}
                  className="flex items-center gap-3 py-2.5 text-sm"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {o.kind === "sponsorship"
                        ? `Sponsor · ${o.label}`
                        : `${o.count} vendor stalls`}
                    </span>
                    <span className="block text-xs text-ink-4">
                      {formatRWF(o.amount, true)}
                    </span>
                  </span>
                  {o.received ? (
                    <Chip tone="success">Received</Chip>
                  ) : canEdit ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void eventsApi
                          .markIncomeReceived(d.event.slug, o.id)
                          .then(
                            () => notify.success(`${o.label} marked received.`),
                            (e) =>
                              notify.error("Couldn't update.", {
                                description: errorText(e),
                              }),
                          )
                      }
                    >
                      Mark received
                    </Button>
                  ) : (
                    <Chip tone="warning">Outstanding</Chip>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-3 text-sm text-ink-4">
              No sponsors or vendor stalls.
            </p>
          )}
        </Panel>
        {missing.length ? (
          <Panel title="Receipts missing" icon={<UploadIcon />}>
            <ul className="flex flex-col gap-2">
              {missing.map((r) => (
                <li
                  key={r.billId}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <span className="min-w-0 flex-1">
                    {r.label} · {r.vendor}{" "}
                    <span className="tabular-nums">
                      {formatRWF(r.amount, true)}
                    </span>
                  </span>
                  {canEdit ? (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRemind(r.billId)}
                      >
                        Remind
                      </Button>
                      <Button size="sm" onClick={() => setUpload(r.billId)}>
                        Upload
                      </Button>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </div>
      <UploadModal
        open={Boolean(upload)}
        onOpenChange={(o) => !o && setUpload(undefined)}
        title="Upload receipt"
        accept="application/pdf,image/*"
        onUpload={async (f) => {
          await eventsApi.attachReceipt(upload!, f.name, f.size, f);
          notify.success("Receipt attached.");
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

export function EventTasksTab() {
  const { d, canEdit } = useEventDetail();
  const toggle = useTaskToggle();
  return (
    <div className="flex flex-col gap-4">
      <TaskList
        title={`Tasks · ${d.tasks.filter((t) => t.doneAt).length} of ${d.tasks.length} done`}
        tasks={d.tasks.map((t) => ({
          id: t.id,
          title: t.title,
          due: t.due,
          done: Boolean(t.doneAt),
          assignee: d.team.find((u) => u.id === t.assigneeId)?.name,
        }))}
        onToggle={canEdit ? toggle : undefined}
      />
      {canEdit && d.event.status !== "closed" ? (
        <Panel>
          <AddTaskInline eventId={d.event.id} team={d.team} />
        </Panel>
      ) : null}
    </div>
  );
}

export function EventDocumentsTab() {
  const { d, canEdit } = useEventDetail();
  return (
    <Panel title={`Documents (${d.documents.length})`} icon={<FileTextIcon />}>
      {d.documents.length ? (
        <ul className="divide-y divide-divider">
          {d.documents.map((doc) => (
            <li key={doc.id} className="flex items-center gap-3 py-2.5 text-sm">
              <DocumentIcon name={doc.name} />
              <span className="min-w-0 flex-1 truncate">{doc.name}</span>
              <span className="text-xs text-ink-4 max-sm:hidden">
                {(doc.sizeBytes / 1_000_000).toFixed(1)} MB
              </span>
              <span className="w-24 text-right text-xs text-ink-4">
                {formatDate(doc.uploadedAt, "short")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<FileTextIcon />}
          title="No documents yet"
          description={
            canEdit ? "Drop venue agreement, permits, quotes." : undefined
          }
        />
      )}
    </Panel>
  );
}

export function EventHistoryTab() {
  const { d } = useEventDetail();
  const h = useQuery(
    () => eventsApi.getEventHistory(d.event.slug),
    [d.event.slug],
  );
  return (
    <Panel title="History" icon={<HistoryIcon />}>
      <PanelBoundary
        loading={h.loading && !h.data}
        error={h.data ? undefined : h.error}
        onRetry={h.retry}
        isEmpty={!h.data?.length}
        empty={
          <p className="py-3 text-sm text-ink-4">No changes recorded yet.</p>
        }
      >
        <ActivityTimeline
          items={(h.data ?? []).map((a) => ({
            id: a.id,
            actor: a.actor,
            action: a.summary,
            time: formatRelative(a.at, now()),
          }))}
        />
      </PanelBoundary>
    </Panel>
  );
}

