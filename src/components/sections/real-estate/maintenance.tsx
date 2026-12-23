"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AirVentIcon,
  BrushIcon,
  Building2Icon,
  CheckCircle2Icon,
  ClockIcon,
  DoorOpenIcon,
  DropletsIcon,
  FileTextIcon,
  HammerIcon,
  PlusIcon,
  ShieldIcon,
  SparklesIcon,
  TimerIcon,
  TriangleAlertIcon,
  WalletIcon,
  WrenchIcon,
  ZapIcon,
} from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { DetailGrid, KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import type { BoardColumn } from "@/components/blocks/schedule";
import { KanbanPage } from "@/components/sections/scaffold/kanban-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { ProgressBar } from "@/components/ui/progress-bar";
import { KeyValueRow } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  realEstateApi,
  useMutation,
  useQuery,
  type ApiError,
} from "@/data/api";
import type { TicketView } from "@/data/api/real-estate-ops";
import { everyPage, useCursorList } from "@/hooks/use-cursor-list";
import { addDays, daysBetween, today } from "@/data/clock";
import { MAINTENANCE_LIMIT } from "@/data/selectors";
import type { MaintenanceTicket } from "@/domain/real-estate";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import type { StatusTone } from "@/lib/tones";
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";

type Category = NonNullable<MaintenanceTicket["category"]>;
export const CATEGORY: Record<Category, { label: string; icon: ReactNode }> = {
  plumbing: { label: "Plumbing", icon: <DropletsIcon /> },
  electrical: { label: "Electrical", icon: <ZapIcon /> },
  security: { label: "Security", icon: <ShieldIcon /> },
  appliance: { label: "Appliance / AC", icon: <AirVentIcon /> },
  painting: { label: "Painting", icon: <BrushIcon /> },
  doors: { label: "Doors & locks", icon: <DoorOpenIcon /> },
  structural: { label: "Structural", icon: <HammerIcon /> },
  cleaning: { label: "Cleaning & pests", icon: <SparklesIcon /> },
  other: { label: "Other", icon: <WrenchIcon /> },
};
const PRIORITY: Record<
  MaintenanceTicket["priority"],
  { label: string; tone: StatusTone; rank: number }
> = {
  urgent: { label: "Urgent", tone: "danger", rank: 0 },
  high: { label: "High", tone: "warning", rank: 1 },
  medium: { label: "Normal", tone: "neutral", rank: 2 },
  low: { label: "Low", tone: "info", rank: 3 },
};
const STATUS: Record<MaintenanceTicket["status"], string> = {
  open: "Reported",
  assigned: "Assigned",
  "in-progress": "In progress",
  done: "Done",
  cancelled: "Cancelled",
};
const COLUMNS: BoardColumn[] = [
  { id: "open", name: "Reported", color: "var(--warning-fill)" },
  { id: "assigned", name: "Assigned", color: "var(--info)" },
  { id: "in-progress", name: "In progress", color: "var(--brand)" },
  { id: "done", name: "Done this week", color: "var(--success)" },
];

export function PriorityChip({ p }: { p: MaintenanceTicket["priority"] }) {
  return <Chip tone={PRIORITY[p].tone}>{PRIORITY[p].label}</Chip>;
}
/** SLA due chip with words, not colour alone: "2d late", "Due today", "Fri 25 Dec". */
export function DueChip({ v }: { v: TicketView }) {
  if (!v.sla) return null;
  const due = v.ticket.dueAt;
  if (v.sla.late)
    return (
      <Chip tone="danger" className="[&_svg]:size-3">
        <TriangleAlertIcon />
        {v.sla.late}d late
      </Chip>
    );
  if (v.sla.dueToday)
    return (
      <Chip tone="warning" className="[&_svg]:size-3">
        <ClockIcon />
        Due today
      </Chip>
    );
  return due ? (
    <Chip className="[&_svg]:size-3">
      <ClockIcon />
      {daysBetween(today(), due) === 1 ? "Tomorrow" : formatDate(due, "short")}
    </Chip>
  ) : null;
}

/** S17 ticket card: priority, category, ref, title, where, who, SLA and cost. Compact for Done. */
export function TicketCard({
  v,
  compact,
}: {
  v: TicketView;
  compact?: boolean;
}) {
  const t = v.ticket;
  const where = `${v.property.name}${v.unit ? ` · ${v.unit.label}` : ""}`;
  if (compact)
    return (
      <div className="flex gap-2 pr-7">
        <CheckCircle2Icon
          className="mt-0.5 size-4 shrink-0 text-success"
          aria-label="Done"
        />
        <div className="min-w-0">
          <div className="text-sm font-medium">{t.title}</div>
          <div className="text-xs text-ink-4">{where}</div>
          <div className="mt-1 text-xs text-ink-3">
            Cost {formatRWF(t.cost ?? 0, true)}
            {t.chargeTo === "landlord" && t.cost
              ? " · Posted to statement"
              : t.chargeTo === "tenant"
                ? " · Charged to tenant"
                : ""}
          </div>
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5 pr-7">
        <PriorityChip p={t.priority} />
        {t.category ? (
          <span className="flex items-center gap-1 text-xs text-ink-3 [&_svg]:size-3.5">
            {CATEGORY[t.category].icon}
            {CATEGORY[t.category].label}
          </span>
        ) : null}
      </div>
      <div className="text-sm leading-snug font-semibold">{t.title}</div>
      <div className="flex items-center gap-1 text-xs text-ink-4">
        <Building2Icon className="size-3 shrink-0" />{" "}
        <span className="truncate">{where}</span>
        <span className="ml-auto shrink-0 font-mono text-[11px]">{t.ref}</span>
      </div>
      {t.estCost ? (
        <div className="text-xs text-ink-3">
          Est. {formatRWF(t.estCost, true)}
          {v.requisition ? (
            <Chip
              tone={v.requisition.status === "approved" ? "success" : "warning"}
              className="ml-1"
            >
              {v.requisition.ref} ·{" "}
              {v.requisition.status === "approved" ? "Approved" : "Pending"}
            </Chip>
          ) : t.estCost > MAINTENANCE_LIMIT ? (
            <Chip tone="warning" className="ml-1">
              Needs approval
            </Chip>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-xs">
          {v.assignee ? (
            <>
              <PersonAvatar name={v.assignee.name} size="xs" />
              <span className="truncate">{v.assignee.name}</span>
            </>
          ) : (
            <span className="text-ink-4">Unassigned</span>
          )}
        </span>
        <DueChip v={v} />
      </div>
    </div>
  );
}

const SPEC = {
  view: {
    ...parseAsEnum(["board", "list"] as const),
    default: "board" as "board" | "list",
  },
  q: { ...parseAsString, default: "" },
  property: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  priority: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  category: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  mine: { ...parseAsBoolean, default: false },
  ticket: { ...parseAsString, default: "" },
  new: { ...parseAsString, default: "" },
};
const col = createColumnHelper<typeof dataTableFeatures, TicketView>();
type Pending =
  | { kind: "assign"; v: TicketView; then?: "in-progress" }
  | { kind: "close"; v: TicketView };

/** One board column, paged by the server. A successful write invalidates every query, so moves show up. */
function useColumn(status: MaintenanceTicket["status"], filters: object) {
  return useInfiniteQuery({
    queryKey: ["maintenance-board", status, filters],
    queryFn: ({ pageParam }) => realEstateApi.pageTickets({ ...filters, status, sort: "-priority", limit: 25, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
}

/** S17 /real-estate/maintenance: board (drag or "Move to…") or list, report issue, assign, close with cost. */
export function MaintenanceBoard() {
  const router = useRouter();
  const { user } = useSession();
  const [q, setQ] = useQueryStates(SPEC);
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const [pending, setPending] = useState<Pending>();
  const weekAgo = addDays(today(), -7);

  const needle = q.q.trim();
  const filters = {
    q: needle || undefined,
    property: q.property.join(",") || undefined,
    priority: q.priority.join(",") || undefined,
    category: q.category.join(",") || undefined,
    assigneeId: q.mine ? user?.id : undefined,
  };
  const key = JSON.stringify(filters);
  // KPIs, the total and the people to assign come with a first page.
  const data = useQuery(() => realEstateApi.pageTickets({ ...filters, status: "open,assigned,in-progress", limit: 1 }), [key]);
  const open = useColumn("open", filters);
  const assigned = useColumn("assigned", filters);
  const started = useColumn("in-progress", filters);
  const done = useColumn("done", { ...filters, resolvedSince: weekAgo });
  const perColumn = [open, assigned, started, done];
  const list = useCursorList(realEstateApi.pageTickets, filters, 25);
  const properties = useQuery(() => realEstateApi.listProperties(), []);
  const k = data.data?.kpis;
  const doneTotal = done.data?.pages[0]?.total ?? 0;
  const resultCount = q.view === "board" ? (data.data?.total ?? 0) + doneTotal : list.total;
  const boardItems = perColumn.flatMap((c) => c.data?.pages.flatMap((p) => p.items) ?? []).map((v) => ({
    id: v.ticket.id,
    name: v.ticket.title,
    column: v.ticket.status,
    v,
  }));
  const columns = COLUMNS.map((c, i) => {
    const query = perColumn[i]!;
    const total = query.data?.pages[0]?.total;
    return {
      ...c,
      meta: total === undefined ? undefined : `${total} in all`,
      footer: query.hasNextPage ? (
        <Button variant="link" size="sm" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Load more
        </Button>
      ) : undefined,
    };
  });

  const restore = (before: MaintenanceTicket) =>
    realEstateApi.restoreTicket(before);
  const onMove = async (id: string, column: string) => {
    const v = boardItems.find((x) => x.id === id)?.v;
    if (!v || v.ticket.status === column) return;
    if (!canEdit) return notify.error("You can only view tickets.");
    if (column === "done") return setPending({ kind: "close", v });
    if (
      (column === "assigned" || column === "in-progress") &&
      !v.ticket.assigneeId
    )
      return setPending({
        kind: "assign",
        v,
        then: column === "in-progress" ? "in-progress" : undefined,
      });
    try {
      const r = await realEstateApi.moveTicket(
        id,
        column as "open" | "assigned" | "in-progress",
      );
      toastUndo(
        `${v.ticket.ref} moved to ${STATUS[column as MaintenanceTicket["status"]]}`,
        () => restore(r.before),
      );
    } catch (e) {
      notify.error("Couldn't move the ticket.", { description: errorText(e) });
    }
  };

  const listCols = col.columns([
    col.accessor((v) => v.ticket.ref, {
      id: "ref",
      header: "Ticket",
      cell: (c) => <MonoRef value={c.getValue()} />,
    }),
    col.accessor((v) => v.ticket.title, {
      id: "title",
      header: "Issue",
      enableSorting: false,
      cell: (c) => (
        <span className="block min-w-48">
          <span className="font-medium">{c.getValue()}</span>
          <span className="block text-xs text-ink-4">
            {c.row.original.property.name}
            {c.row.original.unit ? ` · ${c.row.original.unit.label}` : ""}
          </span>
        </span>
      ),
    }),
    col.accessor((v) => v.ticket.priority, {
      id: "priority",
      header: "Priority",
      cell: (c) => <PriorityChip p={c.row.original.ticket.priority} />,
    }),
    col.accessor((v) => v.ticket.status, {
      id: "status",
      header: "Status",
      cell: (c) => (
        <Chip
          tone={
            c.getValue() === "done"
              ? "success"
              : c.getValue() === "cancelled"
                ? "neutral"
                : "info"
          }
        >
          {STATUS[c.getValue()]}
        </Chip>
      ),
    }),
    col.accessor((v) => v.assignee?.name ?? "", {
      id: "assignee",
      header: "Assignee",
      enableSorting: false,
      cell: (c) =>
        c.getValue() || <span className="text-ink-4">Unassigned</span>,
      meta: { hideBelow: "md" },
    }),
    col.accessor((v) => v.ticket.dueAt ?? "", {
      id: "dueAt",
      header: "Due",
      cell: (c) => <DueChip v={c.row.original} />,
      meta: { hideBelow: "lg" },
    }),
    col.accessor((v) => v.ticket.cost ?? v.ticket.estCost ?? 0, {
      id: "cost",
      header: "Cost",
      enableSorting: false,
      cell: (c) => (
        <span className="tabular-nums">
          {c.row.original.ticket.cost !== undefined
            ? formatRWF(c.row.original.ticket.cost)
            : c.getValue()
              ? `est. ${formatRWF(c.getValue())}`
              : "–"}
        </span>
      ),
      meta: { numeric: true, hideBelow: "md" },
    }),
  ]);

  const panelV = q.ticket ? [...boardItems.map((i) => i.v), ...(list.data?.items ?? [])].find((v) => v.ticket.ref === q.ticket) : undefined;
  return (
    <>
      <ListPage
        title="Maintenance"
        count={k?.open}
        description={
          k
            ? `${k.open} open across ${k.properties} properties · ${k.urgent} urgent · ${k.late} past SLA`
            : "Repair tickets across properties"
        }
        actions={
          <>
            <ExportMenu
              title="Maintenance tickets"
              module="real-estate"
              noun="tickets"
              rows={() => everyPage(realEstateApi.pageTickets, filters)}
              count={list.total}
              columns={[
                { header: "Ref", value: (v) => v.ticket.ref },
                { header: "Title", value: (v) => v.ticket.title },
                { header: "Property", value: (v) => v.property.name },
                { header: "Unit", value: (v) => v.unit?.label ?? "" },
                { header: "Priority", value: (v) => v.ticket.priority },
                { header: "Status", value: (v) => STATUS[v.ticket.status] },
                { header: "Assignee", value: (v) => v.assignee?.name ?? "" },
                { header: "Cost", value: (v) => v.ticket.cost ?? "" },
              ]}
            />
            {canCreate ? (
              <Button onClick={() => setQ({ new: "1" })}>
                <PlusIcon /> Report issue
              </Button>
            ) : null}
          </>
        }
        kpis={
          k ? (
            <KpiRow>
              <KpiCard
                label="Open tickets"
                icon={<WrenchIcon />}
                value={k.open}
                format={String}
                sub={`${k.unassigned} not assigned yet`}
              />
              <KpiCard
                label="Urgent"
                icon={<TriangleAlertIcon />}
                tone={k.urgent ? "danger" : undefined}
                value={k.urgent}
                format={String}
                sub={`${k.late} past their SLA`}
                href="/real-estate/maintenance?priority=urgent"
              />
              <KpiCard
                label="Avg. time to fix"
                icon={<TimerIcon />}
                value={
                  k.avgDays !== undefined ? `${k.avgDays.toFixed(1)} days` : "–"
                }
                sub={
                  k.avgDays !== undefined && k.avgDaysPrev !== undefined
                    ? `${Math.abs(k.avgDays - k.avgDaysPrev).toFixed(1)} d ${k.avgDays <= k.avgDaysPrev ? "faster" : "slower"} than the 90 days before`
                    : "Last 90 days"
                }
              />
              <KpiCard
                label="Spent this month"
                icon={<WalletIcon />}
                value={formatRWF(k.spent)}
                unit="RWF"
                sub={
                  k.budget
                    ? `Budget ${formatRWF(k.budget)} · ${Math.round((k.spent / k.budget) * 100)}%`
                    : "No repairs budget set"
                }
                footer={
                  k.budget ? (
                    <ProgressBar
                      value={k.spent / k.budget}
                      autoTone
                      label="Repairs budget used this month"
                    />
                  ) : undefined
                }
              />
            </KpiRow>
          ) : (
            <KpiRow>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[112px] rounded-card" />
              ))}
            </KpiRow>
          )
        }
        toolbar={
          <ListToolbar
            search={{
              value: q.q,
              onChange: (v) => setQ({ q: v }),
              placeholder: "Search issue, unit or person",
            }}
            filters={[
              {
                key: "property",
                label: "Property",
                value: q.property,
                onChange: (property) => setQ({ property }),
                options: (properties.data ?? []).map((p) => ({ value: p.property.slug, label: p.property.name })),
              },
              {
                key: "priority",
                label: "Priority",
                value: q.priority,
                onChange: (priority) => setQ({ priority }),
                options: Object.entries(PRIORITY).map(([value, p]) => ({
                  value,
                  label: p.label,
                })),
              },
              {
                key: "category",
                label: "Category",
                value: q.category,
                onChange: (category) => setQ({ category }),
                options: Object.entries(CATEGORY).map(([value, c]) => ({
                  value,
                  label: c.label,
                })),
              },
            ]}
            view={{
              value: q.view,
              onChange: (view) => setQ({ view }),
              options: [
                { value: "board", label: "Board" },
                { value: "list", label: "List" },
              ],
            }}
            exportMenu={
              <label className="flex items-center gap-2 text-sm text-ink-3">
                <Switch
                  checked={q.mine}
                  onCheckedChange={(v) => setQ({ mine: v || null })}
                />{" "}
                My tickets
              </label>
            }
            resultCount={data.data ? resultCount : undefined}
            noun="tickets"
          />
        }
        error={data.error && !data.data ? data.error : undefined}
        onRetry={data.retry}
      >
        {q.view === "board" ? (
          <KanbanPage
            columns={columns}
            items={boardItems}
            loading={perColumn.some((c) => c.isPending)}
            onMove={onMove}
            renderCard={(it) => (
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => setQ({ ticket: it.v.ticket.ref })}
              >
                <TicketCard v={it.v} compact={it.v.ticket.status === "done"} />
              </button>
            )}
            empty={
              q.mine ? (
                <EmptyState
                  icon={<WrenchIcon />}
                  title="No tickets assigned to you."
                />
              ) : (
                <EmptyState
                  icon={<WrenchIcon />}
                  title="No maintenance tickets"
                  description="Report an issue when something needs fixing."
                  action={
                    canCreate ? (
                      <Button onClick={() => setQ({ new: "1" })}>
                        Report issue
                      </Button>
                    ) : undefined
                  }
                />
              )
            }
          />
        ) : (
          <DataTable
            views="maintenance"
            exportName="Maintenance"
            {...list.table}
            columns={listCols}
            getRowId={(v) => v.ticket.id}
            onRowClick={(v) => setQ({ ticket: v.ticket.ref })}
            rowTone={(v) => (v.sla?.late ? "danger" : undefined)}
            caption="Maintenance tickets"
            empty={
              <NoResultsState
                icon={<WrenchIcon />}
                title={
                  q.mine
                    ? "No tickets assigned to you match"
                    : "No tickets match these filters"
                }
                onClear={() =>
                  setQ({
                    q: null,
                    property: null,
                    priority: null,
                    category: null,
                    mine: null,
                  })
                }
              />
            }
            mobileCard={(v) => (
              <TicketCard v={v} compact={v.ticket.status === "done"} />
            )}
          />
        )}
      </ListPage>
      {q.ticket ? (
        <SidePanel
          open
          fullPageOnMobile
          onOpenChange={(o) => !o && setQ({ ticket: null })}
          title={panelV?.ticket.title ?? q.ticket}
          description={panelV ? `${panelV.ticket.ref} · ${panelV.property.name}${panelV.unit ? ` ${panelV.unit.label}` : ""}` : undefined}
        >
          <TicketBody
            refText={q.ticket}
            onOpenPage={() =>
              router.push(`/real-estate/maintenance/${q.ticket}`)
            }
          />
        </SidePanel>
      ) : null}
      {q.new ? (
        <ReportIssueModal
          people={data.data?.people ?? []}
          onClose={() => setQ({ new: null })}
        />
      ) : null}
      {pending?.kind === "assign" ? (
        <AssignModal
          v={pending.v}
          people={data.data?.people ?? []}
          onClose={() => setPending(undefined)}
          then={pending.then}
        />
      ) : null}
      {pending?.kind === "close" ? (
        <CloseTicketModal v={pending.v} onClose={() => setPending(undefined)} />
      ) : null}
    </>
  );
}

function AssignModal({
  v,
  people,
  then,
  onClose,
}: {
  v: TicketView;
  people: { id: string; name: string }[];
  then?: "in-progress";
  onClose: () => void;
}) {
  const [who, setWho] = useState<string | undefined>(v.ticket.assigneeId);
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!who) return setErr("Choose who will fix it.");
    setBusy(true);
    try {
      const r = await realEstateApi.updateTicket(v.ticket.id, {
        assigneeId: who,
      });
      if (then) await realEstateApi.moveTicket(v.ticket.id, then);
      toastUndo(
        `Assigned to ${r.assigneeName}${then ? " · in progress" : ""}`,
        () => realEstateApi.restoreTicket(r.before),
      );
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Assign ${v.ticket.ref}`}
      description={v.ticket.title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            Assign
          </Button>
        </>
      }
    >
      <FormField
        label="Who will fix it"
        htmlFor="assignee"
        required
        error={err}
      >
        <Combobox
          id="assignee"
          value={who}
          onChange={(x) => (setWho(x), setErr(undefined))}
          options={people.map((p) => ({ value: p.id, label: p.name }))}
          placeholder="Choose a person"
          searchPlaceholder="Search staff"
        />
      </FormField>
    </Modal>
  );
}

/** Close with the actual cost; landlord-charged costs post to that month's statement. */
function CloseTicketModal({
  v,
  onClose,
}: {
  v: TicketView;
  onClose: () => void;
}) {
  const [cost, setCost] = useState<number | null>(v.ticket.estCost ?? null);
  const [chargeTo, setChargeTo] = useState<"landlord" | "tenant" | "pec">(
    "landlord",
  );
  const [vendor, setVendor] = useState(v.ticket.vendor ?? "");
  const [err, setErr] = useState<string>();
  const run = useMutation(realEstateApi.closeTicket);
  const submit = async () => {
    if (cost === null) return setErr("Enter the actual cost (0 if free).");
    try {
      const r = await run.run(v.ticket.id, { cost, chargeTo, vendor });
      notify.success(
        `${v.ticket.ref} closed · ${formatRWF(cost, true)}${r.landlord && cost ? ` posted to ${r.landlord.name}'s statement` : ""}`,
      );
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  };
  const over =
    (cost ?? 0) > MAINTENANCE_LIMIT && v.requisition?.status !== "approved";
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Close ${v.ticket.ref}`}
      description={`${v.ticket.title} · ${v.property.name}${v.unit ? ` ${v.unit.label}` : ""}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={run.pending}>
            {run.pending ? "Closing…" : "Close ticket"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Actual cost"
          htmlFor="close-cost"
          required
          error={err}
          helper="0 if the fix was free"
        >
          <MoneyField
            id="close-cost"
            value={cost}
            onChange={(x) => (setCost(x), setErr(undefined))}
            aria-invalid={!!err}
          />
        </FormField>
        {over ? (
          <p className="rounded-control bg-warning-soft px-3 py-2 text-xs">
            Over the {formatRWF(MAINTENANCE_LIMIT, true)} limit.{" "}
            {v.requisition
              ? `${v.requisition.ref} must be approved first.`
              : "Request approval from the ticket first."}
          </p>
        ) : null}
        <FormField label="Vendor" htmlFor="close-vendor">
          <Input
            id="close-vendor"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            placeholder="Who did the work"
          />
        </FormField>
        <FormField label="Charge to">
          <Select
            value={chargeTo}
            onValueChange={(x) => setChargeTo(x as typeof chargeTo)}
          >
            <SelectTrigger className="w-full" aria-label="Charge to">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="landlord">
                Landlord ({v.landlord?.name ?? "owner"}) · deducted on the
                statement
              </SelectItem>
              <SelectItem value="tenant">
                Tenant · added to what they owe
              </SelectItem>
              <SelectItem value="pec">PEC · our own cost</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>
    </Modal>
  );
}

function ReportIssueModal({
  people,
  onClose,
}: {
  people: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [v, setV] = useState<Partial<realEstateApi.IssueInput>>({
    priority: "medium",
    category: "plumbing",
  });
  const [errors, setErrors] = useState<
    ReturnType<typeof realEstateApi.issueErrors>
  >({});
  const run = useMutation(realEstateApi.reportIssue);
  const list = useQuery(() => realEstateApi.listProperties(), []);
  const props = (list.data ?? []).map((r) => r.property).filter((p) => p.status === "active");
  const slug = props.find((p) => p.id === v.propertyId)?.slug;
  const detail = useQuery(
    () => (slug ? realEstateApi.getPropertyDetail(slug) : Promise.resolve(undefined)),
    [slug],
  );
  // The query keeps the previous property's data while the next one loads.
  const units = detail.data && detail.data.property.id === v.propertyId ? detail.data.rows.map((r) => r.unit) : [];
  const set = (patch: Partial<realEstateApi.IssueInput>) =>
    setV((x) => ({ ...x, ...patch }));
  const submit = async () => {
    const e = realEstateApi.issueErrors(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      const r = await run.run(v as realEstateApi.IssueInput);
      notify.success(`${r.ticket.ref} reported · ${r.where}`);
      onClose();
    } catch (err) {
      notify.error("Couldn't report the issue.", {
        description: errorText(err),
      });
    }
  };
  return (
    <Modal
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title="Report an issue"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={run.pending}>
            {run.pending ? "Reporting…" : "Report issue"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Property"
          htmlFor="ri-prop"
          required
          error={errors.propertyId}
        >
          <Combobox
            id="ri-prop"
            value={v.propertyId}
            onChange={(propertyId) => set({ propertyId, unitId: undefined })}
            options={props.map((p) => ({ value: p.id, label: p.name }))}
            placeholder="Choose a property"
            searchPlaceholder="Search properties"
          />
        </FormField>
        <FormField
          label="Unit"
          htmlFor="ri-unit"
          helper="Leave empty for common areas"
        >
          <Combobox
            id="ri-unit"
            value={v.unitId}
            onChange={(unitId) => set({ unitId })}
            options={units.map((u) => ({ value: u.id, label: u.label }))}
            placeholder={
              v.propertyId ? "Choose a unit" : "Pick a property first"
            }
            searchPlaceholder="Search units"
          />
        </FormField>
        <FormField
          label="What's wrong"
          htmlFor="ri-title"
          required
          error={errors.title}
          className="sm:col-span-2"
        >
          <Input
            id="ri-title"
            value={v.title ?? ""}
            maxLength={80}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="e.g. Water leak under kitchen sink"
          />
        </FormField>
        <FormField label="Category" required error={errors.category}>
          <Select
            value={v.category}
            onValueChange={(category) =>
              set({ category: category as Category })
            }
          >
            <SelectTrigger className="w-full" aria-label="Category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(CATEGORY).map(([value, c]) => (
                <SelectItem key={value} value={value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="Priority"
          required
          error={errors.priority}
          helper={
            v.priority === "urgent"
              ? "Fix within 24 hours"
              : v.priority === "high"
                ? "Fix within 3 days"
                : v.priority === "low"
                  ? "Within 2 weeks"
                  : "Within a week"
          }
        >
          <Select
            value={v.priority}
            onValueChange={(priority) =>
              set({ priority: priority as MaintenanceTicket["priority"] })
            }
          >
            <SelectTrigger className="w-full" aria-label="Priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PRIORITY).map(([value, p]) => (
                <SelectItem key={value} value={value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Assign to" htmlFor="ri-who" helper="Optional">
          <Combobox
            id="ri-who"
            value={v.assigneeId}
            onChange={(assigneeId) => set({ assigneeId })}
            options={people.map((p) => ({ value: p.id, label: p.name }))}
            placeholder="Unassigned"
            searchPlaceholder="Search staff"
          />
        </FormField>
        <FormField
          label="Cost estimate"
          htmlFor="ri-est"
          error={errors.estCost}
          helper={`Over ${formatRWF(MAINTENANCE_LIMIT)} needs approval`}
        >
          <MoneyField
            id="ri-est"
            value={v.estCost ?? null}
            onChange={(estCost) => set({ estCost: estCost ?? undefined })}
          />
        </FormField>
        <FormField label="Details" htmlFor="ri-desc" className="sm:col-span-2">
          <Textarea
            id="ri-desc"
            value={v.description ?? ""}
            maxLength={500}
            onChange={(e) => set({ description: e.target.value })}
            placeholder="Where exactly, since when, who reported it"
          />
        </FormField>
      </div>
    </Modal>
  );
}

/** Ticket details and actions; used in the board's SidePanel and on the ticket page. */
export function TicketBody({
  refText,
  onOpenPage,
}: {
  refText: string;
  onOpenPage?: () => void;
}) {
  const q = useQuery(() => realEstateApi.getTicket(refText), [refText]);
  const listQ = useQuery(
    () => realEstateApi.pageTickets({ limit: 1 }).then((r) => r.people ?? []),
    [],
  );
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const [modal, setModal] = useState<"assign" | "close">();
  const [busy, setBusy] = useState(false);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load the ticket"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  const v = q.data;
  const t = v.ticket;
  const closed = t.status === "done" || t.status === "cancelled";
  const act = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      notify.success(label);
    } catch (e) {
      notify.error("Couldn't update the ticket.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <PriorityChip p={t.priority} />
        <Chip tone={t.status === "done" ? "success" : "info"}>
          {STATUS[t.status]}
        </Chip>
        <DueChip v={v} />
        {onOpenPage ? (
          <Button
            variant="link"
            size="sm"
            className="ml-auto"
            onClick={onOpenPage}
          >
            Open full page
          </Button>
        ) : null}
      </div>
      {t.description ? (
        <p className="text-sm text-ink-2">{t.description}</p>
      ) : null}
      <DetailGrid>
        <KeyValueRow label="Where">
          <Link
            className="hover:underline"
            href={`/real-estate/properties/${v.property.slug}/maintenance`}
          >
            {v.property.name}
          </Link>
          {v.unit ? ` · ${v.unit.label}` : " · common area"}
        </KeyValueRow>
        <KeyValueRow label="Category">
          {t.category ? CATEGORY[t.category].label : "–"}
        </KeyValueRow>
        <KeyValueRow label="Reported">
          {formatDate(t.reportedAt, "medium")}
          {t.reportedBy ? ` by ${t.reportedBy}` : ""}
        </KeyValueRow>
        <KeyValueRow label="Tenant">{v.tenant?.name ?? "–"}</KeyValueRow>
        <KeyValueRow label="Assignee">
          {v.assignee?.name ?? "Unassigned"}
        </KeyValueRow>
        <KeyValueRow label="Vendor">{t.vendor ?? "–"}</KeyValueRow>
        <KeyValueRow label="Estimate">
          {t.estCost ? formatRWF(t.estCost, true) : "–"}
        </KeyValueRow>
        {t.cost !== undefined ? (
          <KeyValueRow label="Actual cost">
            {formatRWF(t.cost, true)} · charged to {t.chargeTo ?? "landlord"}
          </KeyValueRow>
        ) : null}
        {v.requisition ? (
          <KeyValueRow label="Approval">
            <MonoRef value={v.requisition.ref} /> · {v.requisition.status}
          </KeyValueRow>
        ) : null}
        {t.chargeTo === "landlord" && t.cost && v.landlord ? (
          <KeyValueRow label="Statement">
            <Link
              className="hover:underline"
              href={`/real-estate/landlords/${v.landlord.slug}?period=${(t.resolvedAt ?? "").slice(0, 7)}`}
            >
              Deducted on {v.landlord.name}&apos;s statement
            </Link>
          </KeyValueRow>
        ) : null}
      </DetailGrid>
      {canEdit && !closed ? (
        <Panel title="Next step" icon={<FileTextIcon />}>
          <div className="flex flex-col gap-3">
            {t.estCost && t.estCost > MAINTENANCE_LIMIT && !v.requisition ? (
              <div className="flex flex-col gap-2 rounded-control bg-warning-soft p-3 text-sm">
                Estimate is over the {formatRWF(v.limit, true)} limit.
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    act("Approval requested", async () => {
                      const r = await realEstateApi.requestTicketApproval(t.id);
                      notify.info(
                        `Cost is over the ${formatRWF(v.limit, true)} limit — approval request created (${r.ref})`,
                      );
                    })
                  }
                >
                  Request approval
                </Button>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setModal("assign")}>
                {v.assignee ? "Reassign" : "Assign"}
              </Button>
              {t.status !== "in-progress" ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    t.assigneeId
                      ? act(`${t.ref} moved to In progress`, () =>
                          realEstateApi.moveTicket(t.id, "in-progress"),
                        )
                      : setModal("assign")
                  }
                >
                  Start work
                </Button>
              ) : null}
              <Button onClick={() => setModal("close")}>Close with cost</Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  act(`${t.ref} cancelled`, () =>
                    realEstateApi.moveTicket(t.id, "cancelled"),
                  )
                }
              >
                Cancel ticket
              </Button>
            </div>
          </div>
        </Panel>
      ) : null}
      {modal === "assign" ? (
        <AssignModal
          v={v}
          people={listQ.data ?? []}
          onClose={() => setModal(undefined)}
        />
      ) : null}
      {modal === "close" ? (
        <CloseTicketModal v={v} onClose={() => setModal(undefined)} />
      ) : null}
    </div>
  );
}

/** /real-estate/maintenance/[ref]: the ticket as a page (phones, shared links). */
export function TicketPage({ ticketRef }: { ticketRef: string }) {
  const q = useQuery(() => realEstateApi.getTicket(ticketRef), [ticketRef]);
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This ticket doesn't exist."
        action={
          <Button asChild variant="outline">
            <Link href="/real-estate/maintenance">Back to maintenance</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the ticket"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/real-estate/maintenance"
        className="text-sm text-ink-3 hover:underline"
      >
        ← Maintenance
      </Link>
      <h1 className="text-2xl font-semibold md:text-3xl">
        {q.data?.ticket.title ?? <Skeleton className="h-8 w-64" />}
      </h1>
      <TicketBody refText={ticketRef} />
    </div>
  );
}
