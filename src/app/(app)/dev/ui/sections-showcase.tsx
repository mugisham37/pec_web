"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  BanknoteIcon,
  Building2Icon,
  CalendarPlusIcon,
  FileTextIcon,
  HomeIcon,
  KeyRoundIcon,
  ReceiptIcon,
  StoreIcon,
  WrenchIcon,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import { DataTable, dataTableFeatures } from "@/components/blocks/data-table";
import { EntityHeader } from "@/components/blocks/entity-header";
import { EmptyState } from "@/components/blocks/states";
import {
  DetailPage,
  DetailPanelHeader,
} from "@/components/sections/scaffold/detail-page";
import { KanbanPage } from "@/components/sections/scaffold/kanban-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import {
  OverviewPage,
  PanelBoundary,
  PeriodBar,
} from "@/components/sections/scaffold/overview-page";
import {
  DraftStatus,
  WizardPage,
  type DraftState,
} from "@/components/sections/scaffold/wizard-page";
import {
  ActivityPanel,
  LinkedEntities,
} from "@/components/sections/shared/activity";
import {
  ApprovalPathTimeline,
  ApprovalRow,
  BudgetImpactBar,
  DecisionQueue,
  pathFromApprovals,
  pathFromRoute,
  SignOffCard,
} from "@/components/sections/shared/approvals";
import {
  CloseChecklist,
  EquationStrip,
  MatchedNote,
  PeriodLockBanner,
  ReadinessChecklist,
} from "@/components/sections/shared/checklists";
import { ChoiceTileGroup } from "@/components/sections/shared/choice-tiles";
import { ComingNext } from "@/components/sections/shared/coming-next";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import {
  DocumentPreviewPane,
  FilePreviewPanel,
  PhotoUploader,
  ReceiptViewer,
  UploadModal,
  type Photo,
} from "@/components/sections/shared/files";
import {
  AlertList,
  DeadlineList,
  NeedsAttentionList,
  NotificationItem,
  QuickActionCard,
  RankedList,
  SetupChecklist,
  TaskList,
  WeekStrip,
  type TaskItem,
} from "@/components/sections/shared/lists";
import { LocationPicker } from "@/components/sections/shared/location-picker";
import {
  PartyPicker,
  type Party,
} from "@/components/sections/shared/party-picker";
import {
  AllocationPreview,
  PaymentCollector,
  RecordPaymentForm,
  SendRemindersModal,
} from "@/components/sections/shared/payments";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { PeopleStack } from "@/components/ui/identity";
import { LinkTabs } from "@/components/ui/link-tabs";
import { Money, MonoRef } from "@/components/ui/money";
import { PartyCell } from "@/components/ui/rows";
import { StockImage } from "@/components/ui/stock-image";
import { addDays, at, today } from "@/data/clock";
import { formatDate } from "@/lib/format";
import { useDb } from "@/data/api";
import { invoiceState, openApprovals } from "@/data/selectors";
import type { Invoice } from "@/domain/finance";
import { invoiceTotals, resolveApprovalRoute } from "@/domain/rules";
import type { RwandaLocation } from "@/domain/rwanda";
import { STOCK, imageFor } from "@/data/media";
import { allocate } from "@/lib/allocation";
import { notify } from "@/lib/feedback";
import type { PeriodValue } from "@/lib/period";

const STATES = ["default", "loading", "empty", "error"] as const;
type DemoState = (typeof STATES)[number];
const fail = new Error(
  "The server didn't respond. Check your connection and try again.",
);

/** Renders one section in its four states side by side (or stacked on phones). */
function States({
  title,
  render,
  cols = 2,
}: {
  title: string;
  render: (s: DemoState) => ReactNode;
  cols?: 2 | 4;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-ink-2">{title}</h3>
      <div
        className={
          cols === 4
            ? "grid gap-4 md:grid-cols-2 2xl:grid-cols-4"
            : "grid gap-4 lg:grid-cols-2"
        }
      >
        {STATES.map((s) => (
          <div key={s} className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-[11px] text-ink-4 uppercase">
              {s}
            </span>
            {render(s)}
          </div>
        ))}
      </div>
    </div>
  );
}
const async = (s: DemoState) => ({
  loading: s === "loading",
  error: s === "error" ? fail : undefined,
  onRetry: () => notify.info("Retrying…"),
});
const data = <T,>(s: DemoState, v: T[]): T[] | undefined =>
  s === "loading" ? undefined : s === "empty" ? [] : v;

function Area({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-6">
      <h2 className="border-b border-line pb-2 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

const col = createColumnHelper<typeof dataTableFeatures, Invoice>();
const total = (i: Invoice) => invoiceTotals(i.lines).total;

/** Every P0b scaffold and shared section in default / loading / empty / error. Dev only. */
export function SectionsShowcase() {
  const db = useDb();
  const t = today();
  const approvals = useMemo(() => openApprovals(db), [db]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<
    "all" | "issued" | "overdue" | "paid" | "draft"
  >("all");
  const [dept, setDept] = useState<string[]>([]);
  const [sort, setSort] = useState<"due" | "amount">("due");
  const [view, setView] = useState<"table" | "cards">("table");
  const [period, setPeriod] = useState<PeriodValue>({
    grain: "month",
    anchor: t.slice(0, 7),
  });
  const [compare, setCompare] = useState(true);
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<string>();
  const [loc, setLoc] = useState<Partial<RwandaLocation>>({
    province: "Kigali City",
    district: "Gasabo",
    sector: "Kacyiru",
  });
  const [photos, setPhotos] = useState<Photo[]>(() =>
    STOCK.properties.slice(0, 3).map((src, i) => ({ id: `p${i}`, src })),
  );
  const [party, setParty] = useState<string>();
  const [parties, setParties] = useState<Party[]>(() =>
    db.tenants
      .slice(0, 8)
      .map((x) => ({ id: x.id, name: x.name, meta: x.contact.phone })),
  );
  const [reminders, setReminders] = useState(false);
  const [upload, setUpload] = useState(false);
  const [preview, setPreview] = useState(false);
  const [day, setDay] = useState(t);
  const [tasks, setTasks] = useState<TaskItem[]>([
    {
      id: "t1",
      title: "Confirm sound system with BK Arena",
      due: addDays(t, -1),
      assignee: "Aline Uwase",
      done: false,
    },
    {
      id: "t2",
      title: "Send ticket links to sponsors",
      due: t,
      assignee: "Eric Mugabo",
      done: false,
    },
    { id: "t3", title: "Print door lists", due: addDays(t, 3), done: false },
    { id: "t4", title: "Book security team", done: true },
  ]);
  const [board, setBoard] = useState(() =>
    db.maintenance
      .slice(0, 9)
      .map((m) => ({
        id: m.id,
        name: m.title,
        column: (m.status === "cancelled" ? "done" : m.status) as string,
        ref: m.ref,
        priority: m.priority,
      })),
  );
  const draft: DraftState = {
    status: "saved",
    savedAt: new Date(Date.parse("2026-12-21T09:28:00+02:00")),
  };

  const invoices = useMemo(() => {
    const term = q.trim().toLowerCase();
    return db.invoices
      .filter((i) => (status === "all" ? true : invoiceState(i) === status))
      .filter((i) => !dept.length || dept.includes(i.departmentId))
      .filter(
        (i) =>
          !term ||
          i.ref.toLowerCase().includes(term) ||
          i.customer.name.toLowerCase().includes(term),
      )
      .sort((a, b) =>
        sort === "amount"
          ? total(b) - total(a)
          : a.dueDate.localeCompare(b.dueDate),
      );
  }, [db.invoices, q, status, dept, sort]);
  const columns = col.columns([
    col.accessor("ref", {
      header: "Invoice",
      cell: (c) => (
        <PartyCell name={c.row.original.customer.name} meta={c.getValue()} />
      ),
    }),
    col.accessor("dueDate", { header: "Due", cell: (c) => formatDate(at(c.getValue()), "medium"), meta: { hideBelow: "md" } }),
    col.display({
      id: "state",
      header: "Status",
      cell: (c) => {
        const s = invoiceState(c.row.original);
        return (
          <Chip
            dot
            tone={
              s === "paid"
                ? "success"
                : s === "overdue"
                  ? "danger"
                  : s === "draft"
                    ? "neutral"
                    : "info"
            }
          >
            {s[0]!.toUpperCase() + s.slice(1)}
          </Chip>
        );
      },
    }),
    col.display({
      id: "total",
      header: "Total",
      cell: (c) => <Money amount={total(c.row.original)} />,
      meta: { numeric: true },
    }),
  ]);
  const counts = (s: string) =>
    db.invoices.filter((i) => s === "all" || invoiceState(i) === s).length;

  const a0 = approvals[0];
  const subjectApprovals = a0
    ? db.approvals.filter((x) => x.subject.id === a0.subject.id)
    : [];
  const nameOf = (id: string) => db.users.find((u) => u.id === id)?.name;
  const rentItems = [
    {
      id: "oct",
      label: "October rent · A-102",
      dueDate: "2026-10-05",
      balance: 150_000,
    },
    {
      id: "nov",
      label: "November rent · A-102",
      dueDate: "2026-11-05",
      balance: 450_000,
    },
    {
      id: "dec",
      label: "December rent · A-102",
      dueDate: "2026-12-05",
      balance: 450_000,
    },
  ];
  const deadlines = db.taxReturns
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      title: `${r.type.toUpperCase()} return ${r.period}`,
      date: r.dueDate,
      meta: "Rwanda Revenue Authority",
      href: "/taxes",
    }));
  const notifs = db.notifications.slice(0, 3);
  const doc = db.documents[0];
  const receipts = db.receipts
    .slice(0, 4)
    .map((r, i) => ({
      id: r.id,
      vendor: r.vendor,
      amount: r.amount,
      date: r.date,
      status: r.status,
      src: STOCK.receipts[i % Math.max(1, STOCK.receipts.length)],
    }));
  const kanbanCols = [
    { id: "open", name: "Open", color: "var(--danger)" },
    { id: "assigned", name: "Assigned", color: "var(--warning)" },
    { id: "in-progress", name: "In progress", color: "var(--info)" },
    { id: "done", name: "Done", color: "var(--success)" },
  ];

  return (
    <div className="flex flex-col gap-12">
      <Area id="kit-upgrades" title="Kit upgrades (P0b)">
        <LinkTabs
          label="Demo tabs"
          tabs={[
            { href: "/dev/ui", label: "Overview" },
            { href: "/dev/ui/units", label: "Units", count: 24 },
            { href: "/dev/ui/leases", label: "Leases", count: 22 },
            { href: "/dev/ui/money", label: "Money" },
            { href: "/dev/ui/maintenance", label: "Maintenance", count: 3 },
            { href: "/dev/ui/documents", label: "Documents" },
          ]}
        />
        <KpiRow>
          <KpiCard
            label="Cash on hand"
            value={64_250_000}
            unit="RWF"
            icon={<BanknoteIcon />}
          />
          <KpiCard
            label="Rent collected (Dec)"
            value={128_450_000}
            unit="RWF"
            icon={<HomeIcon />}
          />
          <KpiCard
            label="Overdue invoices"
            value={7}
            format={(n) => String(n)}
            tone="warning"
            icon={<FileTextIcon />}
          />
          <KpiCard
            label="Biggest value"
            value={1_234_567_890}
            unit="RWF"
            icon={<StoreIcon />}
          />
        </KpiRow>
        <div className="flex flex-wrap items-center gap-6">
          <PeopleStack
            names={[
              "Aline Uwase",
              "Eric Mugabo",
              "Diane Kamanzi",
              "Patrick Nshuti",
              "Jean Habimana",
            ]}
          />
          <PeopleStack names={["Aline Uwase", "Eric Mugabo"]} />
          <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:grid-cols-4">
            {[
              imageFor("properties", "prop-1"),
              imageFor("events", "evt-1"),
              imageFor("products", "prd-1"),
              "/stock/missing.jpg",
            ].map((src, i) => (
              <StockImage
                key={i}
                src={src}
                alt="Stock sample"
                ratio="4/3"
                className="w-full rounded-[12px] sm:w-40"
                sizes="160px"
              />
            ))}
          </div>
        </div>
      </Area>

      <Area id="scaffolds" title="Scaffolds">
        <ListPage
          title="Invoices"
          count={invoices.length}
          description="ListPage + ListToolbar + DataTable (mobileCard, 5 per page)"
          actions={<Button>New invoice</Button>}
          toolbar={
            <ListToolbar
              search={{
                value: q,
                onChange: setQ,
                placeholder: "Search invoices",
              }}
              chips={{
                value: status,
                onChange: setStatus,
                options: (
                  ["all", "issued", "overdue", "paid", "draft"] as const
                ).map((s) => ({
                  value: s,
                  label: s === "all" ? "All" : s[0]!.toUpperCase() + s.slice(1),
                  count: counts(s),
                  tone: s === "overdue" ? "warning" : undefined,
                })),
              }}
              filters={[
                {
                  key: "dept",
                  label: "Department",
                  value: dept,
                  onChange: setDept,
                  options: [
                    { value: "real-estate", label: "Real estate" },
                    { value: "events", label: "Events" },
                    { value: "ecommerce", label: "E-commerce" },
                    { value: "finance", label: "Finance" },
                  ],
                },
              ]}
              sort={{
                value: sort,
                onChange: setSort,
                options: [
                  { value: "due", label: "Due date" },
                  { value: "amount", label: "Amount" },
                ],
              }}
              view={{
                value: view,
                onChange: setView,
                options: [
                  { value: "table", label: "Table" },
                  { value: "cards", label: "Cards" },
                ],
              }}
              exportMenu={
                <ExportMenu
                  title="Invoices Dec 2026"
                  noun="invoices"
                  module="invoices"
                  rows={invoices}
                  columns={[
                    { header: "Invoice", value: (i) => i.ref },
                    { header: "Customer", value: (i) => i.customer.name },
                    { header: "Due", value: (i) => i.dueDate },
                    { header: "Status", value: (i) => invoiceState(i) },
                    { header: "Total (RWF)", value: total },
                  ]}
                />
              }
              resultCount={invoices.length}
              noun="invoices"
            />
          }
        >
          <DataTable
            data={invoices}
            columns={columns}
            getRowId={(i) => i.id}
            pageSize={5}
            caption="Invoices"
            empty={
              <EmptyState
                title="No invoices match"
                description="Clear the filters to see all invoices."
              />
            }
            mobileCard={(i) => (
              <div className="flex items-center justify-between gap-3">
                <PartyCell name={i.customer.name} meta={i.ref} />
                <Money amount={total(i)} className="font-medium" />
              </div>
            )}
          />
        </ListPage>
        <States
          title="DataTable (skeleton rows · empty · ListPage error)"
          render={(s) =>
            s === "error" ? (
              <ListPage title="Bills" error={fail} onRetry={() => {}}>
                {null}
              </ListPage>
            ) : (
              <DataTable
                data={s === "default" ? db.invoices.slice(0, 3) : []}
                columns={columns}
                getRowId={(i) => i.id}
                loading={s === "loading"}
                skeletonRows={3}
                empty="No invoices yet. Create the first one to start billing."
                mobileCard={(i) => (
                  <PartyCell name={i.customer.name} meta={i.ref} />
                )}
              />
            )
          }
        />

        <OverviewPage
          header={
            <h3 className="text-xl font-semibold">
              OverviewPage + PeriodBar + PanelBoundary
            </h3>
          }
          period={
            <PeriodBar
              value={period}
              onChange={setPeriod}
              compare={compare}
              onCompareChange={setCompare}
            />
          }
        >
          {STATES.map((s) => (
            <OverviewPage.Item key={s} span={6}>
              <Panel title={`Panel (${s})`}>
                <PanelBoundary
                  {...async(s)}
                  isEmpty={s === "empty"}
                  empty={
                    <EmptyState
                      className="py-6"
                      title="No data for this period"
                    />
                  }
                >
                  <p className="text-sm text-ink-3">
                    Each panel loads and fails on its own.
                  </p>
                </PanelBoundary>
              </Panel>
            </OverviewPage.Item>
          ))}
        </OverviewPage>

        <DetailPage
          header={
            <EntityHeader
              name="Kacyiru Heights"
              title="Kacyiru Heights"
              subtitle="KG 7 Ave · Kacyiru, Gasabo"
              chips={
                <Chip tone="success" dot>
                  Active
                </Chip>
              }
              actions={<Button>Record payment</Button>}
            />
          }
          tabs={[
            { href: "/dev/ui", label: "Overview" },
            { href: "/dev/ui/units", label: "Units", count: 24 },
          ]}
          tabsLabel="Property sections"
          aside={
            <LinkedEntities
              items={[
                {
                  id: "l1",
                  kind: "Lease",
                  refText: "LSE-2026-0102",
                  title: "Unit A-102 · Uwase Aline",
                  href: "/dev/ui",
                  icon: <KeyRoundIcon />,
                },
                {
                  id: "l2",
                  kind: "Invoice",
                  refText: "INV-2026-0412",
                  title: "December rent",
                  href: "/dev/ui",
                  icon: <ReceiptIcon />,
                },
              ]}
            />
          }
        >
          <Panel>
            <DetailPanelHeader
              refText="REQ-2026-0066"
              title="Stage lighting for Kigali Jazz Night"
              status={
                <Chip tone="warning" dot>
                  Pending approval
                </Chip>
              }
              tags={
                <>
                  <Chip tone="events">Events</Chip>
                  <Chip tone="outline">Equipment</Chip>
                </>
              }
              tracker={[
                { label: "Submitted", state: "done" },
                { label: "Manager", state: "done" },
                { label: "Finance", state: "current" },
                { label: "Paid", state: "upcoming" },
              ]}
              actions={[
                { label: "Duplicate", onSelect: () => {} },
                { label: "Cancel request", danger: true, onSelect: () => {} },
              ]}
            />
          </Panel>
        </DetailPage>

        <WizardPage
          title="Add property"
          back={{ href: "/dev/ui", label: "Properties" }}
          step={step}
          onStepChange={setStep}
          draft={draft}
          onFinish={() => notify.success("Kacyiru Heights added")}
          steps={[
            {
              id: "type",
              label: "Type",
              canContinue: Boolean(choice),
              blockedReason: "Pick a property type to continue",
              content: (
                <ChoiceTileGroup
                  label="Property type"
                  value={choice}
                  onChange={setChoice}
                  options={[
                    {
                      value: "apartment",
                      label: "Apartment block",
                      description: "Several units, one building",
                      icon: <Building2Icon />,
                    },
                    {
                      value: "house",
                      label: "House or villa",
                      description: "One household",
                      icon: <HomeIcon />,
                    },
                    {
                      value: "commercial",
                      label: "Commercial",
                      description: "Shops and offices",
                      icon: <StoreIcon />,
                    },
                  ]}
                />
              ),
            },
            {
              id: "where",
              label: "Location",
              content: (
                <LocationPicker value={loc} onChange={setLoc} required />
              ),
            },
            {
              id: "photos",
              label: "Photos",
              optional: true,
              content: <PhotoUploader photos={photos} onChange={setPhotos} />,
            },
          ]}
          aside={
            <Panel title="Preview">
              <StockImage
                src={photos[0]?.src}
                alt="Cover photo"
                className="rounded-[12px]"
              />
              <p className="mt-3 text-sm text-ink-3">
                {[loc.sector, loc.district].filter(Boolean).join(", ") ||
                  "No location yet"}
              </p>
            </Panel>
          }
        />
        <div className="flex flex-wrap gap-6">
          {(["idle", "saving", "saved", "error"] as const).map((st) => (
            <DraftStatus
              key={st}
              state={{ status: st, savedAt: draft.savedAt, retry: () => {} }}
            />
          ))}
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink-2">
            KanbanPage (drag on desktop, grouped list on phone, Move to…
            everywhere)
          </h3>
          <KanbanPage
            columns={kanbanCols}
            items={board}
            onMove={(id, c) => {
              setBoard((b) =>
                b.map((x) => (x.id === id ? { ...x, column: c } : x)),
              );
              notify.success(
                `Moved to ${kanbanCols.find((k) => k.id === c)?.name}`,
              );
            }}
            renderCard={(i) => (
              <div className="flex flex-col gap-1">
                <MonoRef value={i.ref} />
                <span className="text-sm font-medium">{i.name}</span>
                <Chip
                  tone={
                    i.priority === "urgent"
                      ? "danger"
                      : i.priority === "high"
                        ? "warning"
                        : "neutral"
                  }
                  className="self-start"
                >
                  {i.priority}
                </Chip>
              </div>
            )}
          />
        </div>
        <States
          title="KanbanPage states"
          cols={4}
          render={(s) => (
            <KanbanPage
              {...async(s)}
              columns={kanbanCols.slice(0, 2)}
              items={s === "default" ? board.slice(0, 2) : []}
              onMove={() => {}}
              renderCard={(i) => i.name}
              empty={
                <EmptyState
                  title="No tickets"
                  description="Report an issue to start."
                />
              }
            />
          )}
        />
      </Area>

      <Area id="shared" title="Shared sections">
        <States
          title="DecisionQueue"
          render={(s) => (
            <DecisionQueue {...async(s)} approvals={data(s, approvals)} />
          )}
        />
        {a0 ? (
          <Panel title="ApprovalRow (as current user) + ApprovalPathTimeline">
            <ApprovalRow approval={a0} />
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <ApprovalPathTimeline
                steps={pathFromApprovals(subjectApprovals, nameOf)}
              />
              <ApprovalPathTimeline
                steps={pathFromRoute(
                  resolveApprovalRoute({
                    subject: "requisition",
                    amount: 3_400_000,
                    department: "events",
                    requesterRole: "department-staff",
                  }),
                )}
              />
            </div>
          </Panel>
        ) : null}
        <States
          title="ApprovalPathTimeline"
          cols={4}
          render={(s) => (
            <ApprovalPathTimeline
              {...async(s)}
              steps={data(s, pathFromApprovals(subjectApprovals, nameOf))}
            />
          )}
        />
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="BudgetImpactBar">
            <BudgetImpactBar
              label="Events · Equipment"
              budget={12_000_000}
              spent={7_800_000}
              committed={1_500_000}
              request={1_850_000}
            />
            <BudgetImpactBar
              className="mt-6"
              label="Events · Marketing"
              budget={4_000_000}
              spent={3_600_000}
              request={900_000}
            />
          </Panel>
          <SignOffCard
            statement="I confirm November 2026 balances are complete and correct."
            signerRole="Finance manager"
            onSign={() => notify.success("November 2026 signed off")}
          />
          <SignOffCard
            statement="VAT return for November 2026."
            signerRole="Finance manager"
            signedBy={{
              name: "Diane Kamanzi",
              at: "2026-12-14T16:20:00+02:00",
            }}
          />
        </div>
        <States
          title="DeadlineList (list · calendar variant)"
          render={(s) => (
            <DeadlineList
              {...async(s)}
              variant={s === "default" ? "calendar" : "list"}
              items={data(s, deadlines)}
              viewAllHref="/taxes"
            />
          )}
        />
        <States
          title="AlertList"
          render={(s) => (
            <AlertList
              {...async(s)}
              items={data(s, [
                {
                  id: "a1",
                  tone: "danger" as const,
                  title: "3 tenants are over 60 days late",
                  description: "1,350,000 RWF outstanding",
                  action: {
                    label: "Send reminders",
                    onClick: () => setReminders(true),
                  },
                },
                {
                  id: "a2",
                  tone: "warning" as const,
                  title: "Lease A-204 ends in 12 days",
                  action: { label: "Open lease", href: "/dev/ui" },
                },
                {
                  id: "a3",
                  tone: "info" as const,
                  title: "BK statement for December is ready to reconcile",
                },
              ])}
            />
          )}
        />
        <States
          title="NeedsAttentionList"
          render={(s) => (
            <NeedsAttentionList
              {...async(s)}
              items={data(s, [
                {
                  id: "n1",
                  label: "Rent invoices overdue",
                  count: 12,
                  href: "/real-estate/rent",
                  tone: "danger" as const,
                },
                {
                  id: "n2",
                  label: "Leases expiring in 30 days",
                  count: 4,
                  href: "/real-estate/tenants",
                  tone: "warning" as const,
                },
                {
                  id: "n3",
                  label: "Maintenance tickets open",
                  count: 6,
                  href: "/real-estate/maintenance",
                },
              ])}
            />
          )}
        />
        <States
          title="RankedList"
          render={(s) => (
            <RankedList
              {...async(s)}
              title="Top properties by rent"
              items={data(
                s,
                db.properties
                  .slice(0, 6)
                  .map((p, i) => ({
                    id: p.id,
                    label: p.name,
                    value: 18_000_000 - i * 2_350_000,
                    meta: `${20 - i} units`,
                  })),
              )}
            />
          )}
        />
        <div className="grid gap-4 md:grid-cols-3">
          <QuickActionCard
            icon={<BanknoteIcon />}
            title="Record rent payment"
            description="MoMo, cash or bank"
            onClick={() => notify.info("Opens the payment form")}
          />
          <QuickActionCard
            icon={<CalendarPlusIcon />}
            title="Create event"
            description="Tickets, budget and tasks"
            href="/dev/ui"
            shortcut="N E"
          />
          <QuickActionCard
            icon={<WrenchIcon />}
            title="Report an issue"
            description="Maintenance for a unit"
            href="/dev/ui"
          />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <SetupChecklist
            items={[
              { id: "s1", title: "Add your company details", done: true },
              { id: "s2", title: "Invite your team", done: true },
              {
                id: "s3",
                title: "Add the first property",
                description: "Units, rent and landlord",
                done: false,
                href: "/real-estate/properties/new",
                actionLabel: "Add property",
              },
              {
                id: "s4",
                title: "Connect MTN MoMo",
                done: false,
                href: "/settings",
              },
            ]}
          />
          <TaskList
            tasks={tasks}
            onToggle={(id, done) =>
              setTasks((ts) =>
                ts.map((x) => (x.id === id ? { ...x, done } : x)),
              )
            }
          />
        </div>
        <States
          title="TaskList"
          cols={4}
          render={(s) => (
            <TaskList {...async(s)} tasks={data(s, tasks.slice(0, 2))} />
          )}
        />
        <Panel title="WeekStrip">
          <WeekStrip
            start={addDays(t, -((new Date(t).getUTCDay() + 6) % 7))}
            counts={{ [t]: 3, [addDays(t, 2)]: 1, [addDays(t, 4)]: 2 }}
            selected={day}
            onSelect={setDay}
          />
        </Panel>
        <Panel title="NotificationItem">
          <div className="flex flex-col gap-1">
            {notifs.map((n) => (
              <NotificationItem
                key={n.id}
                n={n}
                onToggleRead={() => notify.info("Toggled")}
              />
            ))}
          </div>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="RecordPaymentForm (MoMo: number ending 0 declines, 9 times out)">
            <RecordPaymentForm
              payer="Uwase Aline"
              items={rentItems}
              onSubmit={async (p) =>
                notify.success(
                  `Payment of ${p.amount.toLocaleString("en-US")} RWF recorded for Unit A-102`,
                )
              }
            />
          </Panel>
          <div className="flex flex-col gap-6">
            <Panel title="AllocationPreview (overpayment → credit)">
              <AllocationPreview allocation={allocate(1_200_000, rentItems)} />
            </Panel>
            <Panel title="PaymentCollector (box office)">
              <PaymentCollector
                amount={25_000}
                methods={["momo", "airtel", "cash"]}
                pushDelayMs={1500}
                defaultPhone="0788123450"
                onCollected={(p) => notify.success(`Paid by ${p.method}`)}
              />
            </Panel>
            <Panel title="SendRemindersModal · PartyPicker · UploadModal · FilePreviewPanel">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setReminders(true)}>
                    Send reminders
                  </Button>
                  <Button variant="outline" onClick={() => setUpload(true)}>
                    Upload files
                  </Button>
                  <Button variant="outline" onClick={() => setPreview(true)}>
                    Preview file
                  </Button>
                </div>
                <PartyPicker
                  kind="tenant"
                  parties={parties}
                  value={party}
                  onChange={setParty}
                  onCreate={async (p) => {
                    const n = {
                      id: `new-${parties.length}`,
                      name: p.name,
                      meta: p.phone,
                    };
                    setParties((x) => [...x, n]);
                    return n;
                  }}
                />
                <PartyPicker
                  kind="supplier"
                  parties={undefined}
                  loading
                  onChange={() => {}}
                />
              </div>
            </Panel>
          </div>
        </div>

        <States
          title="ReadinessChecklist"
          render={(s) => (
            <ReadinessChecklist
              {...async(s)}
              title="Ready to file?"
              checks={data(s, [
                {
                  id: "r1",
                  state: "ok" as const,
                  label: "All November sales invoices have EBM numbers",
                },
                {
                  id: "r2",
                  state: "warn" as const,
                  label: "2 bills have no receipt photo",
                  fix: { label: "Add receipts", href: "/finance/bills" },
                },
                {
                  id: "r3",
                  state: "fail" as const,
                  label: "BK account isn't reconciled for November",
                  fix: { label: "Reconcile", href: "/finance/reconciliation" },
                },
              ])}
            />
          )}
        />
        <States
          title="CloseChecklist"
          render={(s) => (
            <CloseChecklist
              {...async(s)}
              tasks={data(s, [
                {
                  id: "c1",
                  title: "Reconcile bank accounts",
                  detail: "BK, Equity, MoMo float",
                  state: "done" as const,
                  owner: "Diane K.",
                },
                {
                  id: "c2",
                  title: "Review unpaid bills",
                  state: "progress" as const,
                  owner: "Jean H.",
                  href: "/finance/bills",
                },
                {
                  id: "c3",
                  title: "Post depreciation",
                  state: "todo" as const,
                },
                { id: "c4", title: "Lock November", state: "locked" as const },
              ])}
            />
          )}
        />
        <EquationStrip
          left={{ label: "Output VAT", amount: 8_420_000 }}
          right={{ label: "Input VAT", amount: 3_115_000 }}
          result={{ label: "VAT payable", amount: 5_305_000 }}
          note={
            <MatchedNote>Matches the ledger (2200 VAT payable)</MatchedNote>
          }
        />
        <PeriodLockBanner
          period="Nov 2026"
          lockedBy="Diane Kamanzi"
          onRequestReopen={() => notify.info("Request sent to the CEO")}
        />

        <div className="flex flex-col gap-6">
          <States
            title="DocumentPreviewPane"
            render={(s) => (
              <DocumentPreviewPane
                {...async(s)}
                file={
                  s === "empty" || s === "loading"
                    ? undefined
                    : doc
                      ? {
                          id: doc.id,
                          name: doc.name,
                          sizeBytes: doc.sizeBytes,
                          version: doc.version,
                          uploadedAt: doc.uploadedAt,
                          uploader: nameOf(doc.uploaderId),
                          locked: doc.locked,
                          confidential: doc.confidential,
                          linkedTo: doc.link ? `${doc.link.type}` : undefined,
                        }
                      : undefined
                }
              />
            )}
          />
          <States
            title="ReceiptViewer"
            render={(s) => (
              <ReceiptViewer {...async(s)} receipts={data(s, receipts)} />
            )}
          />
        </div>
        <States
          title="ActivityPanel (comments are stored as audit events)"
          render={(s) =>
            s === "default" && db.auditEvents[0] ? (
              <ActivityPanel
                entity={db.auditEvents[0].entity}
                entityRef={db.auditEvents[0].entityRef}
              />
            ) : (
              <ActivityPanel
                {...async(s)}
                entity={{ type: "demo", id: `none-${s}` }}
                entityRef="DEMO-0001"
              />
            )
          }
        />
        <States
          title="LinkedEntities"
          cols={4}
          render={(s) => (
            <LinkedEntities
              {...async(s)}
              items={data(s, [
                {
                  id: "x1",
                  kind: "Contract",
                  refText: "CTR-2026-0014",
                  title: "BK Arena venue hire",
                  href: "/contracts",
                  icon: <FileTextIcon />,
                },
              ])}
            />
          )}
        />
        <Panel title="LocationPicker (errors) · ChoiceTileGroup (error)">
          <div className="flex flex-col gap-6">
            <LocationPicker
              value={{}}
              onChange={() => {}}
              required
              errors={{
                province: "Choose a province",
                district: "Choose a district",
                sector: "Choose a sector",
              }}
            />
            <ChoiceTileGroup
              label="Lease type"
              columns={2}
              value={undefined}
              onChange={() => {}}
              error="Pick a lease type"
              options={[
                {
                  value: "residential",
                  label: "Residential",
                  description: "Monthly rent, no VAT",
                },
                {
                  value: "commercial",
                  label: "Commercial",
                  description: "VAT may apply",
                  badge: <Chip tone="info">18% VAT</Chip>,
                },
              ]}
            />
          </div>
        </Panel>
        <ComingNext
          title="Audit log"
          description="Every change, approval and sign-in across PEC. This screen is in the next design round."
          back={{ href: "/dev/ui", label: "Back to UI kit" }}
        />
      </Area>

      <SendRemindersModal
        open={reminders}
        onOpenChange={setReminders}
        recipients={db.tenants
          .slice(0, 6)
          .map((x, i) => ({
            id: x.id,
            name: x.name,
            phone: i === 4 ? undefined : x.contact.phone,
            email: x.contact.email,
            amount: 450_000 * (1 + (i % 3)),
            daysLate: 12 + i * 9,
          }))}
        onSend={() => new Promise((r) => setTimeout(r, 900))}
      />
      <UploadModal
        open={upload}
        onOpenChange={setUpload}
        accept="application/pdf,image/*"
        onUpload={(f) =>
          new Promise((res, rej) =>
            setTimeout(
              () =>
                f.name.includes("fail")
                  ? rej(new Error("Upload failed. Try again."))
                  : res(f),
              1200,
            ),
          )
        }
      />
      <FilePreviewPanel
        open={preview}
        onOpenChange={setPreview}
        file={
          doc
            ? {
                id: doc.id,
                name: doc.name,
                sizeBytes: doc.sizeBytes,
                version: doc.version,
                uploadedAt: doc.uploadedAt,
              }
            : undefined
        }
      />
    </div>
  );
}
