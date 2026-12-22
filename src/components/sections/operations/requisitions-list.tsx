"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClipboardListIcon,
  ClockIcon,
  FileTextIcon,
  PlusIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useSession } from "@/components/auth/session";
import { KpiCard } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState,
} from "@/components/blocks/states";
import {
  DetailPage,
  DetailPanelHeader,
} from "@/components/sections/scaffold/detail-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { ActivityPanel } from "@/components/sections/shared/activity";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { PersonAvatar } from "@/components/ui/identity";
import { Money, MonoRef } from "@/components/ui/money";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { operationsApi, useQuery } from "@/data/api";
import {
  canSeeAllRequisitions,
  type RequisitionScope,
} from "@/data/api/operations";
import { today } from "@/data/clock";
import {
  categoryLabel,
  REQ_STAGES,
  REQUISITION_CATEGORIES,
  requisitionKpis,
  type RequisitionRow,
} from "@/data/selectors/requisitions";
import { formatCompactRWF, formatDate, formatRWF } from "@/lib/format";
import { departments } from "@/lib/tones";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { RequestProgress, RequisitionStatusChip } from "./requisition-bits";
import {
  copyLink,
  RequisitionActions,
  RequisitionBody,
  requisitionError,
} from "./requisition-parts";

const TABS = ["all", ...REQ_STAGES.map((s) => s.id)] as const;
type Tab = (typeof TABS)[number];
const SPEC = {
  scope: { ...parseAsString, default: "" },
  status: { ...parseAsEnum(TABS), default: "all" as Tab },
  q: { ...parseAsString, default: "" },
  dept: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  cat: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  amt: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  with: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  req: { ...parseAsString, default: "", history: "push" as const },
};
/** Amount filter buckets (RWF, upper bound exclusive). */
const AMOUNTS = [
  { value: "lt500k", label: "Under 500,000", min: 0, max: 500_000 },
  { value: "500k-2m", label: "500,000 – 2M", min: 500_000, max: 2_000_000 },
  { value: "2m-5m", label: "2M – 5M", min: 2_000_000, max: 5_000_000 },
  { value: "gte5m", label: "5M and above", min: 5_000_000, max: Infinity },
];
const inAmount = (keys: string[], n: number) =>
  !keys.length ||
  AMOUNTS.some((a) => keys.includes(a.value) && n >= a.min && n < a.max);
const col = createColumnHelper<typeof dataTableFeatures, RequisitionRow>();
const short = (name?: string) =>
  name ? `${name.split(" ")[0]} ${name.split(" ")[1]?.[0] ?? ""}.` : "—";

function AgeChip({ row }: { row: RequisitionRow }) {
  return row.age ? (
    <Chip tone={row.age.tone}>{row.age.label}</Chip>
  ) : (
    <span className="text-ink-5">–</span>
  );
}

/** S33: requisitions across scopes with pipeline KPIs, status tabs and a detail SidePanel (`?req=`). */
export function RequisitionsList() {
  const { user } = useSession();
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const allowAll = !!user && canSeeAllRequisitions(user);
  const allowDept = !!user && (allowAll || user.role === "department-manager");
  const scope: RequisitionScope =
    q.scope &&
    (q.scope === "mine" ||
      (q.scope === "department" && allowDept) ||
      (q.scope === "all" && allowAll))
      ? q.scope
      : allowAll
        ? "all"
        : allowDept
          ? "department"
          : "mine";
  const data = useQuery(() => operationsApi.listRequisitions(scope), [scope]);
  const rows = useMemo(() => data.data ?? [], [data.data]);
  const needle = q.q.trim().toLowerCase();
  const base = rows.filter(
    (r) =>
      (!q.dept.length || q.dept.includes(r.requisition.departmentId)) &&
      (!q.cat.length || q.cat.includes(r.requisition.category)) &&
      inAmount(q.amt, r.total) &&
      (!q.with.length || q.with.includes(r.with?.user?.id ?? "")) &&
      (!needle ||
        [
          r.requisition.ref,
          r.requisition.title,
          r.requisition.payee.name,
          r.requester?.name ?? "",
        ].some((x) => x.toLowerCase().includes(needle))),
  );
  const count = (t: Tab) =>
    t === "all" ? base.length : base.filter((r) => r.stage === t).length;
  const shown = base.filter((r) => q.status === "all" || r.stage === q.status);
  const k = requisitionKpis(rows);
  const needsMe = rows.filter((r) => r.needsMe).length;
  const scopeLabel =
    scope === "mine"
      ? "my requests"
      : scope === "department"
        ? user?.department
          ? departments[user.department].label
          : "my department"
        : "all departments";
  const panelRow = q.req
    ? rows.find((r) => r.requisition.ref === q.req)
    : undefined;
  const tab = (t: Tab) => setQ({ status: t });

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((r) => r.requisition.ref, {
          id: "ref",
          header: "Request",
          cell: (c) => (
            <span className="block min-w-48">
              <MonoRef value={c.getValue()} />
              <span className="block text-sm font-medium text-ink">
                {c.row.original.requisition.title || "Untitled draft"}
              </span>
            </span>
          ),
        }),
        col.accessor((r) => r.requisition.departmentId, {
          id: "dept",
          header: "Department",
          cell: (c) => <DepartmentChip department={c.getValue()} />,
          meta: { hideBelow: "xl" },
        }),
        col.accessor((r) => r.requester?.name ?? "", {
          id: "requester",
          header: "Requester",
          cell: (c) => (
            <span className="flex items-center gap-2 whitespace-nowrap">
              <PersonAvatar name={c.getValue() || "?"} size="xs" />
              {short(c.getValue())}
            </span>
          ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor((r) => r.total, {
          id: "amount",
          header: "Amount (RWF)",
          cell: (c) => (
            <span className="font-medium tabular-nums">
              {formatRWF(c.getValue())}
            </span>
          ),
          meta: { numeric: true },
        }),
        col.display({
          id: "progress",
          header: "Progress",
          cell: (c) => <RequestProgress steps={c.row.original.track} />,
          meta: { hideBelow: "md" },
        }),
        col.accessor((r) => r.with?.user?.name ?? "", {
          id: "with",
          header: "With",
          cell: (c) =>
            c.row.original.with ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="flex items-center gap-2 whitespace-nowrap"
                    tabIndex={0}
                  >
                    <PersonAvatar
                      name={c.getValue() || c.row.original.with.label}
                      size="xs"
                    />
                    {c.getValue() === user?.name ? "You" : short(c.getValue())}
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  {c.getValue() || "—"} · {c.row.original.with.label}
                </TooltipContent>
              </Tooltip>
            ) : (
              <span className="text-ink-5">–</span>
            ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor((r) => r.requisition.status, {
          id: "status",
          header: "Status",
          cell: (c) => <RequisitionStatusChip status={c.getValue()} />,
        }),
        col.display({
          id: "age",
          header: "Age",
          cell: (c) => <AgeChip row={c.row.original} />,
          // 2xl: at 1440 with the sidebar, Age is what makes the "…" column overflow.
          meta: { hideBelow: "2xl" },
        }),
        col.display({
          id: "actions",
          header: () => <span className="sr-only">Actions</span>,
          cell: (c) => {
            const r = c.row.original.requisition;
            return (
              // Keep menu clicks from also opening the row's panel.
              <span
                onClick={(e) => e.stopPropagation()}
                className="flex justify-end"
              >
                <ActionMenu
                  label={`Actions for ${r.ref}`}
                  items={[
                    { label: "Open", onSelect: () => setQ({ req: r.ref }) },
                    {
                      label: "Open full page",
                      onSelect: () => router.push(`/requisitions/${r.ref}`),
                    },
                    ...(c.row.original.stage === "receipts-due" ||
                    c.row.original.stage === "to-check"
                      ? [
                          {
                            label: "Reconcile receipts",
                            onSelect: () =>
                              router.push(`/requisitions/${r.ref}/reconcile`),
                          },
                        ]
                      : []),
                    {
                      label: "Copy link",
                      onSelect: () => copyLink(`/requisitions/${r.ref}`),
                    },
                  ]}
                />
              </span>
            );
          },
        }),
      ]),
    [user?.name, router, setQ],
  );

  const kpi = (
    label: string,
    v: { amount: number; count: number },
    icon: React.ReactNode,
    t: Tab,
    tone?: "warning" | "danger",
  ) => (
    <button
      type="button"
      onClick={() => tab(t)}
      className="text-left"
      aria-pressed={q.status === t}
    >
      <KpiCard
        label={label}
        value={formatCompactRWF(v.amount)}
        valueTitle={formatRWF(v.amount, true)}
        sub={`${v.count} request${v.count === 1 ? "" : "s"}`}
        icon={icon}
        tone={tone}
      />
    </button>
  );

  return (
    <ListPage
      title="Requisitions"
      count={data.data ? rows.length : undefined}
      description={
        data.data
          ? `${formatDate(today(), "long").replace(/^\d+ /, "")} · ${scopeLabel}${needsMe ? ` · ${needsMe} need you` : ""}`
          : "Fund requests, approvals, payments and receipts"
      }
      error={
        data.error && !data.data ? requisitionError(data.error) : undefined
      }
      onRetry={data.retry}
      actions={
        <>
          {allowDept ? (
            <>
              <SegmentedControl
                aria-label="Whose requests"
                className="max-md:hidden"
                value={scope}
                onChange={(v) => setQ({ scope: v, status: "all" })}
                segments={[
                  { value: "mine", label: "My requests" },
                  { value: "department", label: "Department" },
                  ...(allowAll
                    ? [{ value: "all" as const, label: "All" }]
                    : []),
                ]}
              />
              <Select
                value={scope}
                onValueChange={(v) =>
                  setQ({ scope: v as RequisitionScope, status: "all" })
                }
              >
                <SelectTrigger
                  aria-label="Whose requests"
                  className="md:hidden"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mine">My requests</SelectItem>
                  <SelectItem value="department">Department</SelectItem>
                  {allowAll ? (
                    <SelectItem value="all">All departments</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
            </>
          ) : null}
          <ExportMenu
            title="Requisitions"
            module="requisitions"
            noun="requisitions"
            rows={shown}
            columns={[
              { header: "Ref", value: (r) => r.requisition.ref },
              { header: "Title", value: (r) => r.requisition.title },
              {
                header: "Department",
                value: (r) => r.requisition.departmentId,
              },
              { header: "Requester", value: (r) => r.requester?.name ?? "" },
              {
                header: "Category",
                value: (r) => categoryLabel(r.requisition.category),
              },
              { header: "Amount", value: (r) => r.total },
              { header: "Status", value: (r) => r.requisition.status },
              { header: "Payee", value: (r) => r.requisition.payee.name },
            ]}
          />
          <Button asChild>
            <Link href="/requisitions/new">
              <PlusIcon /> Request funds
            </Link>
          </Button>
        </>
      }
      kpis={
        data.data ? (
          <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-5 [&>*]:max-md:w-[44%] [&>*]:max-md:shrink-0 [&>*]:max-md:snap-start">
            {kpi("Requested", k.requested, <FileTextIcon />, "all")}
            {kpi("Pending approval", k.pending, <ClockIcon />, "in-approval")}
            {kpi("Approved – to pay", k.toPay, <WalletIcon />, "to-pay")}
            {kpi("Paid", k.paid, <CheckCircle2Icon />, "completed")}
            {kpi(
              "Receipts missing",
              k.receiptsMissing,
              <AlertCircleIcon />,
              "receipts-due",
              k.overdue
                ? "danger"
                : k.receiptsMissing.count
                  ? "warning"
                  : undefined,
            )}
          </div>
        ) : undefined
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Search requests, payees, refs…",
          }}
          chips={{
            options: TABS.map((t) => ({
              value: t,
              label:
                t === "all" ? "All" : REQ_STAGES.find((s) => s.id === t)!.label,
              count: count(t),
            })),
            value: q.status,
            onChange: (v) => setQ({ status: v }),
            label: "Status",
          }}
          filters={[
            ...(scope !== "mine"
              ? [
                  {
                    key: "dept",
                    label: "Department",
                    options: (
                      Object.keys(departments) as (keyof typeof departments)[]
                    )
                      .filter((d) => d !== "tax")
                      .map((d) => ({ value: d, label: departments[d].label })),
                    value: q.dept,
                    onChange: (v: string[]) => setQ({ dept: v }),
                  },
                ]
              : []),
            {
              key: "cat",
              label: "Category",
              options: REQUISITION_CATEGORIES.map((c) => ({
                value: c.code,
                label: `${c.group} › ${c.label}`,
              })),
              value: q.cat,
              onChange: (v) => setQ({ cat: v }),
            },
            {
              key: "amt",
              label: "Amount",
              options: AMOUNTS.map(({ value, label }) => ({ value, label })),
              value: q.amt,
              onChange: (v: string[]) => setQ({ amt: v }),
            },
            {
              key: "with",
              label: "Current approver",
              options: [
                ...new Map(
                  rows
                    .filter((r) => r.with?.user)
                    .map((r) => [r.with!.user!.id, r.with!.user!.name]),
                ),
              ]
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([value, label]) => ({ value, label })),
              value: q.with,
              onChange: (v: string[]) => setQ({ with: v }),
            },
          ]}
          resultCount={data.data ? shown.length : undefined}
          noun="requests"
        />
      }
      panel={
        q.req ? (
          <SidePanel
            open
            size="md"
            fullPageOnMobile
            onOpenChange={(o) => !o && setQ({ req: "" })}
            title={<span className="sr-only">Requisition {q.req}</span>}
            footer={
              <PanelFooter
                reqRef={q.req}
                onFull={() => router.push(`/requisitions/${q.req}`)}
              />
            }
          >
            <PanelContent reqRef={q.req} />
          </SidePanel>
        ) : null
      }
    >
      <DataTable
        data={shown}
        columns={columns}
        getRowId={(r) => r.requisition.id}
        loading={data.loading && !data.data}
        activeRowId={panelRow?.requisition.id}
        onRowClick={(r) =>
          r.requisition.status === "draft"
            ? router.push(`/requisitions/${r.requisition.ref}/edit`)
            : setQ({ req: r.requisition.ref })
        }
        rowTone={(r) =>
          r.age?.tone === "danger" && r.stage === "receipts-due"
            ? "danger"
            : undefined
        }
        mobileCard={(r) => <RequisitionCard row={r} />}
        pageSize={12}
        caption="Requisitions"
        empty={
          rows.length ? (
            <NoResultsState
              icon={<ClipboardListIcon />}
              title="No requests match."
              description="Clear a filter or search for another payee."
              onClear={() => setQ({ q: "", dept: [], cat: [], status: "all" })}
            />
          ) : (
            <EmptyState
              icon={<ClipboardListIcon />}
              title={
                scope === "mine"
                  ? "You haven't requested funds yet."
                  : "No requests here yet."
              }
              description="Ask for money for a purchase or an event cost; it goes to the right approvers."
              action={
                <Button asChild>
                  <Link href="/requisitions/new">
                    <PlusIcon /> Request funds
                  </Link>
                </Button>
              }
            />
          )
        }
      />
    </ListPage>
  );
}

/** Phone card: ref, title, amount, status, who it's with. */
function RequisitionCard({ row }: { row: RequisitionRow }) {
  const r = row.requisition;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <MonoRef value={r.ref} />
          <div className="truncate text-sm font-medium">
            {r.title || "Untitled draft"}
          </div>
        </div>
        <Money amount={row.total} className="shrink-0 font-semibold" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <RequisitionStatusChip status={r.status} />
        {row.age ? <AgeChip row={row} /> : null}
        {row.with?.user ? (
          <span className="ml-auto flex items-center gap-1.5 text-xs text-ink-4">
            <PersonAvatar name={row.with.user.name} size="xs" />{" "}
            {short(row.with.user.name)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function useDetail(reqRef: string) {
  return useQuery(() => operationsApi.getRequisition(reqRef), [reqRef]);
}

function PanelContent({ reqRef }: { reqRef: string }) {
  const d = useDetail(reqRef);
  const router = useRouter();
  if (d.error && !d.data)
    return (
      <ErrorState
        title="Couldn't open this request"
        description={requisitionError(d.error)}
        onRetry={d.retry}
      />
    );
  if (!d.data) return <LinesSkeleton rows={10} />;
  const r = d.data.requisition;
  return (
    <div className="flex flex-col gap-5">
      <DetailPanelHeader
        refText={r.ref}
        title={r.title}
        status={<RequisitionStatusChip status={r.status} />}
        tags={<DepartmentChip department={r.departmentId} />}
        actions={[
          {
            label: "Open full page",
            onSelect: () => router.push(`/requisitions/${r.ref}`),
          },
          {
            label: "Copy link",
            onSelect: () => copyLink(`/requisitions?req=${r.ref}`),
          },
        ]}
      />
      <RequisitionBody d={d.data} />
    </div>
  );
}

function PanelFooter({
  reqRef,
  onFull,
}: {
  reqRef: string;
  onFull: () => void;
}) {
  const d = useDetail(reqRef);
  return d.data ? <RequisitionActions d={d.data} onOpenFull={onFull} /> : null;
}

/** Full requisition page (`/requisitions/[reqRef]`): deep links and phones. */
export function RequisitionPage({ reqRef }: { reqRef: string }) {
  const d = useDetail(reqRef);
  if (d.error && !d.data)
    return (
      <ErrorState
        title="Couldn't open this request"
        description={requisitionError(d.error)}
        onRetry={d.retry}
        action={
          <Button asChild variant="outline">
            <Link href="/requisitions">Back to requisitions</Link>
          </Button>
        }
      />
    );
  if (!d.data) return <LinesSkeleton rows={12} />;
  const r = d.data.requisition;
  return (
    <DetailPage
      header={
        <div className="flex flex-col gap-3">
          <Link
            href="/requisitions"
            className="text-sm text-ink-3 hover:text-ink"
          >
            ← Requisitions
          </Link>
          <DetailPanelHeader
            refText={r.ref}
            title={
              <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
                {r.title || "Untitled draft"}
              </h1>
            }
            status={<RequisitionStatusChip status={r.status} />}
            tags={<DepartmentChip department={r.departmentId} />}
            actions={[
              {
                label: "Copy link",
                onSelect: () => copyLink(`/requisitions/${r.ref}`),
              },
            ]}
          />
          <div className="max-md:hidden">
            <RequisitionActions d={d.data} />
          </div>
        </div>
      }
      aside={
        <ActivityPanel
          entity={{ type: "requisition", id: r.id }}
          entityRef={r.ref}
        />
      }
      mobileActions={<RequisitionActions d={d.data} />}
    >
      <RequisitionBody
        d={d.data}
        className="rounded-card border border-line bg-surface p-4 md:p-6"
      />
    </DetailPage>
  );
}
