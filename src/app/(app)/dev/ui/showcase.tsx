"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { startOfMonth } from "date-fns";
import {
  BanknoteIcon,
  BuildingIcon,
  CreditCardIcon,
  LandmarkIcon,
  SmartphoneIcon,
  TrendingUpIcon,
  WalletIcon,
} from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import {
  BulkActionBar,
  StickyFooterBar,
  UnsavedChangesBar,
} from "@/components/blocks/bars";
import {
  CardGrid,
  DetailGrid,
  KpiCard,
  KpiRow,
  ListCard,
  MediaCard,
  Panel,
  SummaryStrip,
} from "@/components/blocks/cards";
import { DataTable, dataTableFeatures } from "@/components/blocks/data-table";
import {
  AttachmentList,
  DocumentViewer,
  PaperDocument,
  QrCode,
} from "@/components/blocks/documents";
import { EntityHeader, PageHeader } from "@/components/blocks/entity-header";
import {
  AccountTransferCard,
  ApprovalStepCards,
  ComparisonTable,
  LineItemsEditor,
  PaymentMethodPicker,
  RuleBuilder,
  type Condition,
} from "@/components/blocks/forms";
import { GroupedMoneyTable } from "@/components/blocks/grouped-money-table";
import { MatrixGrid } from "@/components/blocks/matrix-grid";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import {
  KanbanBoard,
  MonthCalendar,
  type BoardItem,
} from "@/components/blocks/schedule";
import {
  EmptyState,
  ErrorState,
  NoAccess,
  OfflineState,
  ProcessingState,
  SuccessReceipt,
} from "@/components/blocks/states";
import {
  ActivityTimeline,
  DiffBlock,
  Tracker,
  VerticalPath,
} from "@/components/blocks/timeline";
import {
  AgingBar,
  BarLineChart,
  BulletBar,
  ChartCard,
  ComparisonBars,
  DonutChart,
  GaugeChart,
  StackedBarChart,
  TrendChart,
  WaterfallChart,
} from "@/components/charts";
import {
  DashboardGrid,
  FormPageWithSummary,
  StepFlow,
} from "@/components/patterns";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { Combobox, MultiSelect } from "@/components/ui/combobox";
import { DatePicker, DateRangePicker } from "@/components/ui/date-picker";
import { DateText, RelativeTime } from "@/components/ui/date-text";
import { Banner, Callout } from "@/components/ui/feedback";
import { FilterChipGroup, FilterDropdown } from "@/components/ui/filters";
import { FormField } from "@/components/ui/form-field";
import {
  FileTypeIcon,
  InitialsSquare,
  Logo,
  PeopleStack,
  PersonAvatar,
} from "@/components/ui/identity";
import {
  ConfidenceTag,
  CountBadge,
  DeltaChip,
  Dot,
  StatusCircle,
} from "@/components/ui/indicators";
import { InlineEditTitle } from "@/components/ui/inline-edit";
import { Input } from "@/components/ui/input";
import { Money, MonoRef } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { PasswordField } from "@/components/ui/password-field";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  CheckItem,
  DateTile,
  DenominationRow,
  FileRow,
  KeyValueRow,
  LegendItem,
  MoneyRow,
  PartyCell,
  PermissionItem,
  PersonCell,
  SectionHeading,
  StatTile,
  ToggleRow,
  TotalRow,
} from "@/components/ui/rows";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sparkline } from "@/components/ui/sparkline";
import { Textarea } from "@/components/ui/textarea";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { departments, chartColor } from "@/lib/tones";
import type { LineItem } from "@/lib/money";
import type { DateRange } from "react-day-picker";
import { SectionsShowcase } from "./sections-showcase";

// Fixed "now" for the demo data (render must stay pure).
const NOW = Date.now();

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-4 border-b border-line pb-2 text-lg font-semibold">
        {title}
      </h2>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}
const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3">{children}</div>
);

type Tx = {
  id: string;
  date: string;
  party: string;
  ref: string;
  dept: "finance" | "events";
  amount: number;
  status: "Paid" | "Overdue" | "Pending";
};
const txs: Tx[] = [
  {
    id: "1",
    date: "Mon 21 Dec",
    party: "Kigali Heights Ltd",
    ref: "INV-2026-0412",
    dept: "finance",
    amount: 1850000,
    status: "Paid",
  },
  {
    id: "2",
    date: "Mon 21 Dec",
    party: "Umuganda Events",
    ref: "INV-2026-0413",
    dept: "events",
    amount: 649000,
    status: "Overdue",
  },
  {
    id: "3",
    date: "Fri 18 Dec",
    party: "MTN Rwanda",
    ref: "BILL-0088",
    dept: "finance",
    amount: -352000,
    status: "Pending",
  },
];
const col = createColumnHelper<typeof dataTableFeatures, Tx>();
const columns = col.columns([
  col.accessor("party", {
    header: "Party",
    cell: (c) => <PartyCell name={c.getValue()} meta={c.row.original.ref} />,
  }),
  col.accessor("dept", {
    header: "Department",
    cell: (c) => <DepartmentChip department={c.getValue()} />,
    meta: { hideBelow: "md" },
  }),
  col.accessor("status", {
    header: "Status",
    cell: (c) => (
      <Chip
        dot
        tone={
          c.getValue() === "Paid"
            ? "success"
            : c.getValue() === "Overdue"
              ? "danger"
              : "warning"
        }
      >
        {c.getValue()}
      </Chip>
    ),
  }),
  col.accessor("amount", {
    header: "Amount",
    cell: (c) => <Money amount={c.getValue()} signed />,
    meta: { numeric: true, footer: <Money amount={2147000} /> },
  }),
]);

const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => ({
  month: m,
  income: 30_000_000 + i * 1_700_000,
  expense: 22_000_000 + ((i * 7) % 5) * 1_100_000,
  net: 8_000_000 + i * 900_000,
}));

const noop = () => () => {};

/** Client-only: demo data uses the current time, which would differ between server and client. */
export function Showcase() {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? <Kit /> : null;
}

function Kit() {
  const [seg, setSeg] = useState<"month" | "quarter" | "year">("month");
  const [filter, setFilter] = useState<"all" | "paid" | "overdue">("all");
  const [multi, setMulti] = useState<string[]>([]);
  const [combo, setCombo] = useState<string>();
  const [date, setDate] = useState<Date>();
  const [range, setRange] = useState<DateRange>();
  const [amount, setAmount] = useState<number | null>(1850000);
  const [pw, setPw] = useState("");
  const [toggle, setToggle] = useState(true);
  const [title, setTitle] = useState("Office supplies Q1");
  const [count, setCount] = useState(12);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [selection, setSelection] = useState<Record<string, true>>({});
  const [lines, setLines] = useState<LineItem[]>([
    {
      id: "l1",
      description: "Printer paper A4",
      quantity: 20,
      unitPrice: 6500,
      vat: "standard",
    },
  ]);
  const [conds, setConds] = useState<Condition[]>([
    { id: "c1", field: "amount", operator: "gt", value: "5,000,000" },
  ]);
  const [method, setMethod] = useState("momo");
  const [pick, setPick] = useState<number>();
  const [month, setMonth] = useState(() => startOfMonth(NOW));
  const [board, setBoard] = useState<BoardItem[]>([
    { id: "k1", name: "Leak in unit 4B", column: "open" },
    { id: "k2", name: "Repaint lobby", column: "progress" },
    { id: "k3", name: "Replace gate lock", column: "done" },
  ]);
  const [flowDone, setFlowDone] = useState(false);
  const fields = [
    {
      value: "amount",
      label: "Amount",
      operators: [
        { value: "gt", label: "is over" },
        { value: "lt", label: "is under" },
      ],
    },
    {
      value: "dept",
      label: "Department",
      operators: [{ value: "eq", label: "is" }],
    },
  ];

  return (
    <div className="flex flex-col gap-12 pb-24">
      <PageHeader
        title="UI kit"
        description="Every PEC building block. Dev only, not shipped."
        actions={<Logo />}
      />

      <Section id="atoms" title="Atoms">
        <Row>
          <Button>Primary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Delete</Button>
          <Button variant="destructive">Void</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Button
            onClick={() =>
              toast.success("Invoice sent", {
                description: "INV-2026-0412 to Kigali Heights",
              })
            }
          >
            Toast
          </Button>
        </Row>
        <Row>
          {(
            [
              "success",
              "warning",
              "danger",
              "info",
              "neutral",
              "brand",
              "outline",
            ] as const
          ).map((t) => (
            <Chip key={t} tone={t} dot>
              {t}
            </Chip>
          ))}
          {(Object.keys(departments) as (keyof typeof departments)[]).map(
            (d) => (
              <DepartmentChip key={d} department={d} />
            ),
          )}
          <Chip tone="brand" count={3} onRemove={() => {}}>
            Filter
          </Chip>
        </Row>
        <Row>
          <Dot tone="success" /> <Dot tone="danger" /> <CountBadge count={7} />{" "}
          <CountBadge count={120} tone="danger" />
          <DeltaChip value={0.124} /> <DeltaChip value={-0.05} />{" "}
          <DeltaChip value={0.08} goodWhenUp={false} />
          {(["done", "progress", "todo", "blocked", "locked"] as const).map(
            (s) => (
              <StatusCircle key={s} state={s} />
            ),
          )}
          <ConfidenceTag value={0.62} />
        </Row>
        <Row>
          <Money amount={64250000} unit /> <Money amount={-352000} signed />{" "}
          <Money amount={850000} signed />{" "}
          <MonoRef value="INV-2026-0412" copy />
          <DateText value={new Date(NOW)} format="long" />{" "}
          <RelativeTime value={new Date(NOW - 3_600_000)} />
        </Row>
        <Row>
          <PersonAvatar name="Diane Kamanzi" />{" "}
          <PeopleStack
            names={[
              "Diane Kamanzi",
              "Eric Mugabo",
              "Aline Uwase",
              "Jean Bosco",
            ]}
          />
          <InitialsSquare name="Kigali Heights" />{" "}
          <InitialsSquare name="Kigali Heights" size="lg" />
          {["report.pdf", "sheet.xlsx", "photo.jpg", "notes.docx"].map((n) => (
            <FileTypeIcon key={n} name={n} />
          ))}
          <Sparkline data={[3, 5, 4, 6, 8, 7, 9]} />{" "}
          <Sparkline data={[9, 7, 8, 5, 4, 3]} color={chartColor.danger} />
        </Row>
        <div className="grid max-w-xl gap-3">
          <ProgressBar value={0.42} label="Budget used" />
          <ProgressBar value={0.86} autoTone pace={0.97} />
          <ProgressBar value={1.12} autoTone />
          <ProgressBar
            segments={[
              { value: 0.5, tone: "success" },
              { value: 0.2, tone: "warning" },
              { value: 0.1, tone: "danger" },
            ]}
          />
        </div>
      </Section>

      <Section id="molecules" title="Molecules">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <FormField
            label="Customer"
            htmlFor="cust"
            required
            helper="Pick or create."
          >
            <Combobox
              id="cust"
              value={combo}
              onChange={setCombo}
              options={[
                { value: "kh", label: "Kigali Heights Ltd" },
                { value: "ue", label: "Umuganda Events" },
              ]}
              onCreate={(t) => toast(`Create “${t}”`)}
            />
          </FormField>
          <FormField label="Tags" htmlFor="tags">
            <MultiSelect
              id="tags"
              value={multi}
              onChange={setMulti}
              options={[
                { value: "a", label: "Rent" },
                { value: "b", label: "Utilities" },
                { value: "c", label: "Payroll" },
              ]}
            />
          </FormField>
          <FormField label="Amount" htmlFor="amt" auto>
            <MoneyField
              id="amt"
              value={amount}
              onChange={setAmount}
              quickAmounts={[500000, 1000000]}
              max={5000000}
            />
          </FormField>
          <FormField label="Due date" htmlFor="due">
            <DatePicker id="due" value={date} onChange={setDate} />
          </FormField>
          <FormField label="Period">
            <DateRangePicker value={range} onChange={setRange} />
          </FormField>
          <FormField
            label="TIN"
            htmlFor="tin"
            lowConfidence
            helper="Read from the receipt, please confirm."
            aside="9 digits"
          >
            <Input id="tin" defaultValue="10234567" />
          </FormField>
          <FormField label="Password" htmlFor="pw">
            <PasswordField
              id="pw"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              showStrength
            />
          </FormField>
          <FormField
            label="Note"
            htmlFor="note"
            error="Add a reason over 5,000,000 RWF."
          >
            <Textarea id="note" aria-invalid />
          </FormField>
          <FormField label="Search">
            <SearchInput placeholder="Search invoices…" shortcut="/" />
          </FormField>
        </div>
        <Row>
          <SegmentedControl
            value={seg}
            onChange={setSeg}
            segments={[
              { value: "month", label: "Month" },
              { value: "quarter", label: "Quarter" },
              { value: "year", label: "Year" },
            ]}
          />
          <FilterChipGroup
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: 3 },
              { value: "paid", label: "Paid", count: 1 },
              { value: "overdue", label: "Overdue", count: 1 },
            ]}
          />
          <FilterDropdown
            label="Department"
            value={multi}
            onChange={setMulti}
            options={[
              { value: "a", label: "Finance" },
              { value: "b", label: "Events" },
            ]}
          />
          <ActionMenu
            items={[
              { label: "Edit", onSelect: () => {} },
              { label: "Duplicate", onSelect: () => {} },
              "separator",
              {
                label: "Delete",
                danger: true,
                onSelect: () => setConfirm(true),
              },
            ]}
          />
          <InlineEditTitle value={title} onSave={setTitle} />
        </Row>
        <div className="grid gap-4 md:grid-cols-2">
          <Banner
            tone="warning"
            action={
              <Button size="sm" variant="outline">
                Review
              </Button>
            }
          >
            3 invoices are overdue by more than 30 days.
          </Banner>
          <Callout tone="info">
            VAT returns are due on the 15th of each month.
          </Callout>
          <UploadDropzone
            onFiles={(f) => toast(`${f.length} file(s)`)}
            accept="application/pdf,image/*"
            maxSize={10_000_000}
            onReject={(f, r) => toast.error(`${f.name}: ${r}`)}
          />
          <Panel title="Rows">
            <MoneyRow label="Rent" amount={2400000} from={2200000} />
            <TotalRow label="Total" amount={64250000} double unit />
            <KeyValueRow label="Owner">
              <PersonCell name="Diane Kamanzi" meta="Finance" />
            </KeyValueRow>
            <CheckItem state="ok">Bank statement matched</CheckItem>
            <CheckItem state="warn">2 unmatched lines</CheckItem>
            <PermissionItem allowed>Approve expenses</PermissionItem>
            <PermissionItem allowed={false}>Delete invoices</PermissionItem>
            <DateTile
              date={new Date(NOW)}
              title="VAT return"
              meta="RRA · monthly"
            />
            <FileRow name="contract.pdf" size={248000} meta="Uploaded today" />
            <ToggleRow
              id="t1"
              label="Email receipts"
              description="Send a copy to the customer"
              checked={toggle}
              onCheckedChange={setToggle}
            />
            <LegendItem color={chartColor.brand} label="Income" value="38.6M" />
            <DenominationRow note={5000} count={count} onCount={setCount} />
            <SectionHeading step={2} title="Payment details" />
            <StatTile
              label="Collected"
              value="92%"
              sub="of billed"
              tone="success"
            />
          </Panel>
        </div>
      </Section>

      <Section id="cards" title="Cards, headers, timelines">
        <EntityHeader
          name="Kigali Heights Ltd"
          title="Kigali Heights Ltd"
          subtitle="Tenant since Mar 2024 · TIN 102345678"
          chips={
            <Chip tone="success" dot>
              Active
            </Chip>
          }
          actions={<Button variant="outline">Edit</Button>}
        />
        <KpiRow>
          <KpiCard
            label="Cash on hand"
            value={64250000}
            unit="RWF"
            icon={<WalletIcon />}
            delta={<DeltaChip value={0.12} />}
            trend={[3, 4, 5, 4, 6, 7]}
          />
          <KpiCard
            label="Income this month"
            value={38600000}
            icon={<TrendingUpIcon />}
            sub="vs 34.4M last month"
            href="#cards"
          />
          <KpiCard
            label="Overdue"
            value={4120000}
            icon={<BanknoteIcon />}
            tone="danger"
          />
          <KpiCard
            label="Occupancy"
            value="94%"
            icon={<BuildingIcon />}
            footer={<ProgressBar value={0.94} />}
          />
        </KpiRow>
        <SummaryStrip operators={["minus", "equals"]} highlightLast>
          <StatTile label="Output VAT" value={<Money amount={6948000} />} />
          <StatTile label="Input VAT" value={<Money amount={2310000} />} />
          <StatTile
            label="VAT payable"
            value={<Money amount={4638000} unit />}
          />
        </SummaryStrip>
        <div className="grid gap-6 lg:grid-cols-2">
          <ListCard title="Needs your decision" count={3} viewAllHref="#cards">
            <PartyCell
              name="Office chairs ×12"
              meta="Requisition · 1,440,000 RWF"
            />
            <PartyCell name="Fuel advance" meta="Expense · 120,000 RWF" />
          </ListCard>
          <Panel title="Details">
            <DetailGrid>
              <KeyValueRow label="Reference">
                <MonoRef value="REQ-0091" />
              </KeyValueRow>
              <KeyValueRow label="Requested">
                <DateText value={new Date(NOW)} />
              </KeyValueRow>
            </DetailGrid>
          </Panel>
        </div>
        <CardGrid>
          {["Profit & loss", "Cash flow", "VAT summary"].map((t) => (
            <MediaCard
              key={t}
              title={t}
              description="Monthly, by department"
              preview={
                <Sparkline
                  data={[2, 4, 3, 6, 5, 8]}
                  className="size-full p-4"
                />
              }
              footer="Updated today"
            />
          ))}
        </CardGrid>
        <Panel title="Progress">
          <Tracker
            steps={[
              { label: "Submitted", state: "done", meta: "18 Dec" },
              { label: "Manager", state: "done" },
              { label: "Finance", state: "current" },
              { label: "Payment", state: "upcoming" },
              { label: "Receipts", state: "optional" },
            ]}
          />
        </Panel>
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel title="Approval path">
            <VerticalPath
              steps={[
                { label: "Eric (Manager)", state: "done", meta: "Approved" },
                { label: "Diane (Finance)", state: "current" },
                { label: "CEO", state: "upcoming", meta: "Over 5M" },
              ]}
            />
          </Panel>
          <Panel title="Activity">
            <ActivityTimeline
              items={[
                {
                  id: "a",
                  actor: "Eric Mugabo",
                  action: "approved",
                  time: "2h ago",
                  quote: "Fine, within budget.",
                },
                {
                  id: "b",
                  actor: "Aline Uwase",
                  action: "submitted the request",
                  time: "Yesterday",
                },
              ]}
            />
          </Panel>
          <Panel title="Change">
            <DiffBlock
              changes={[
                { field: "amount", before: "1,200,000", after: "1,440,000" },
                {
                  field: "status",
                  before: "",
                  after: "Draft",
                  unchanged: true,
                },
              ]}
            />
          </Panel>
        </div>
      </Section>

      <Section id="tables" title="Tables">
        <DataTable
          data={txs}
          columns={columns}
          getRowId={(r) => r.id}
          groupBy={(r) => r.date}
          activeRowId="1"
          onRowClick={() => setPanel(true)}
          selection={selection}
          onSelectionChange={setSelection}
          rowTone={(r) => (r.status === "Overdue" ? "danger" : undefined)}
          renderExpanded={(r) => (
            <span className="text-sm text-ink-3">Ref {r.ref}</span>
          )}
          showFooter
          stickyFirstColumn
          caption="Transactions"
        />
        <DataTable data={[]} columns={columns} getRowId={(r) => r.id} loading />
        <GroupedMoneyTable
          columns={[
            { key: "dec", label: "Dec" },
            { key: "nov", label: "Nov" },
          ]}
          lines={[
            { kind: "section", label: "Income" },
            {
              kind: "line",
              id: "rent",
              label: "Rent",
              values: { dec: 24000000, nov: 23500000 },
            },
            {
              kind: "line",
              id: "tix",
              label: "Tickets",
              values: { dec: 14600000, nov: 10900000 },
            },
            {
              kind: "subtotal",
              id: "ti",
              label: "Total income",
              values: { dec: 38600000, nov: 34400000 },
            },
            {
              kind: "result",
              id: "np",
              label: "Net profit",
              values: { dec: 12400000, nov: 9800000 },
            },
          ]}
        />
        <MatrixGrid
          rows={[
            { id: "r1", label: "Rent" },
            { id: "r2", label: "Utilities" },
          ]}
          columns={[
            { id: "q1", label: "Q1" },
            { id: "q2", label: "Q2" },
          ]}
          renderCell={(r, c) => (
            <Money
              amount={
                (r === "r1" ? 6 : 1) *
                (c === "q1" ? 1_000_000 : 1_200_000)
              }
            />
          )}
        />
      </Section>

      <Section id="charts" title="Charts">
        <DashboardGrid>
          <DashboardGrid.Item span={8}>
            <ChartCard
              title="Income vs expenses"
              action={
                <SegmentedControl
                  size="sm"
                  value={seg}
                  onChange={setSeg}
                  segments={[
                    { value: "month", label: "6M" },
                    { value: "quarter", label: "Q" },
                    { value: "year", label: "Y" },
                  ]}
                />
              }
              summary="Income rose every month since July."
            >
              <BarLineChart
                data={months}
                xKey="month"
                series={[
                  { key: "income", label: "Income", color: chartColor.brand },
                  {
                    key: "expense",
                    label: "Expenses",
                    color: chartColor.navy,
                  },
                  {
                    key: "net",
                    label: "Net",
                    color: chartColor.success,
                    type: "line",
                  },
                ]}
              />
            </ChartCard>
          </DashboardGrid.Item>
          <DashboardGrid.Item span={4}>
            <ChartCard title="Income by department">
              <DonutChart
                centerLabel="This month"
                data={[
                  {
                    key: "re",
                    label: "Real estate",
                    value: 24_000_000,
                    color: departments["real-estate"].color,
                  },
                  {
                    key: "ev",
                    label: "Events",
                    value: 9_600_000,
                    color: departments.events.color,
                  },
                  {
                    key: "ec",
                    label: "E-commerce",
                    value: 5_000_000,
                    color: departments.ecommerce.color,
                  },
                ]}
              />
            </ChartCard>
          </DashboardGrid.Item>
          <DashboardGrid.Item span={6}>
            <ChartCard title="Expenses by department">
              <StackedBarChart
                data={months}
                xKey="month"
                series={[
                  {
                    key: "expense",
                    label: "Operations",
                    color: chartColor.brand,
                  },
                  { key: "net", label: "Payroll", color: chartColor.teal },
                ]}
              />
            </ChartCard>
          </DashboardGrid.Item>
          <DashboardGrid.Item span={6}>
            <ChartCard title="Cash balance">
              <TrendChart
                data={months}
                xKey="month"
                series={[
                  { key: "income", label: "Balance", color: chartColor.brand },
                ]}
                target={{ value: 35_000_000, label: "Target" }}
              />
            </ChartCard>
          </DashboardGrid.Item>
          <DashboardGrid.Item span={6}>
            <ChartCard title="Cash flow bridge">
              <WaterfallChart
                steps={[
                  { label: "Opening", value: 52_000_000, total: true },
                  { label: "Income", value: 38_600_000 },
                  { label: "Expenses", value: -21_300_000 },
                  { label: "Tax", value: -5_050_000 },
                  { label: "Closing", value: 0, total: true },
                ]}
              />
            </ChartCard>
          </DashboardGrid.Item>
          <DashboardGrid.Item span={6}>
            <ChartCard title="Collection & budgets">
              <div className="grid gap-6 sm:grid-cols-2">
                <GaugeChart value={0.92} label="Collection rate" />
                <div className="flex flex-col gap-4">
                  <BulletBar
                    label="Marketing"
                    actual={4_200_000}
                    target={5_000_000}
                  />
                  <BulletBar
                    label="Repairs"
                    actual={3_100_000}
                    target={2_500_000}
                  />
                </div>
              </div>
            </ChartCard>
          </DashboardGrid.Item>
          <DashboardGrid.Item span={6}>
            <ChartCard title="Top customers">
              <ComparisonBars
                items={[
                  { label: "Kigali Heights", value: 12_400_000 },
                  { label: "Umuganda Events", value: 8_100_000 },
                  { label: "Inzu Shop", value: 3_900_000 },
                ]}
              />
            </ChartCard>
          </DashboardGrid.Item>
          <DashboardGrid.Item span={6}>
            <ChartCard title="Receivables aging">
              <AgingBar
                buckets={[
                  {
                    label: "Current",
                    value: 9_200_000,
                    color: chartColor.success,
                  },
                  { label: "1–30", value: 3_100_000, color: chartColor.blue },
                  {
                    label: "31–60",
                    value: 1_400_000,
                    color: chartColor.warning,
                  },
                  { label: "60+", value: 900_000, color: chartColor.danger },
                ]}
              />
            </ChartCard>
          </DashboardGrid.Item>
        </DashboardGrid>
      </Section>

      <Section id="forms" title="Form organisms">
        <FormPageWithSummary
          header={<SectionHeading step={1} title="Invoice lines" />}
          summary={
            <Panel title="Summary">
              <TotalRow label="Lines" amount={lines.length} />
            </Panel>
          }
        >
          <LineItemsEditor items={lines} onChange={setLines} />
        </FormPageWithSummary>
        <ComparisonTable
          columns={[
            { title: "Simba Supplies", subtitle: "3 days" },
            { title: "Ndoli Office", subtitle: "5 days" },
          ]}
          rows={[
            {
              label: "Total",
              values: [
                <Money key="a" amount={1440000} />,
                <Money key="b" amount={1520000} />,
              ],
            },
            { label: "Warranty", values: ["1 year", "2 years"] },
          ]}
          bestIndex={0}
          selectedIndex={pick}
          onSelect={setPick}
        />
        <RuleBuilder
          conditions={conds}
          fields={fields}
          onChange={setConds}
          steps={
            <ApprovalStepCards
              steps={[
                { id: "s1", approver: "Line manager" },
                {
                  id: "s2",
                  approver: "Finance manager",
                  detail: "Diane Kamanzi",
                },
              ]}
              onAdd={() => {}}
              onRemove={() => {}}
            />
          }
        />
        <div className="grid gap-6 lg:grid-cols-2">
          <PaymentMethodPicker
            value={method}
            onChange={setMethod}
            methods={[
              {
                value: "momo",
                label: "MTN MoMo",
                description: "Instant",
                icon: <SmartphoneIcon />,
              },
              {
                value: "airtel",
                label: "Airtel Money",
                icon: <SmartphoneIcon />,
              },
              {
                value: "bank",
                label: "Bank transfer",
                description: "1–2 days",
                icon: <LandmarkIcon />,
              },
              {
                value: "card",
                label: "Card",
                icon: <CreditCardIcon />,
                disabled: true,
              },
            ]}
          />
          <div className="flex flex-col gap-3">
            <AccountTransferCard
              direction="from"
              name="BK Current"
              detail="•••• 4421"
              balance={64250000}
              amount={amount ?? 0}
              icon={<LandmarkIcon />}
            />
            <AccountTransferCard
              direction="to"
              name="Petty cash"
              balance={320000}
              amount={amount ?? 0}
              icon={<WalletIcon />}
            />
          </div>
        </div>
        <Panel title="Step flow">
          <StepFlow
            steps={[
              {
                id: "a",
                label: "Amount",
                content: (
                  <MoneyField value={amount} onChange={setAmount} size="xl" />
                ),
              },
              {
                id: "b",
                label: "Method",
                content: <p className="text-sm">Method: {method}</p>,
              },
              {
                id: "c",
                label: "Confirm",
                content: (
                  <p className="text-sm">
                    Pay <Money amount={amount ?? 0} unit />
                  </p>
                ),
                continueLabel: "Pay now",
              },
            ]}
            onFinish={() => setFlowDone(true)}
            done={
              flowDone ? (
                <SuccessReceipt
                  title="Payment recorded"
                  actions={
                    <Button
                      variant="outline"
                      onClick={() => setFlowDone(false)}
                    >
                      Start over
                    </Button>
                  }
                />
              ) : undefined
            }
          />
        </Panel>
      </Section>

      <Section id="schedule" title="Calendar & board">
        <MonthCalendar
          today={new Date(NOW)}
          month={month}
          onMonthChange={setMonth}
          events={[
            {
              id: "e1",
              date: new Date(NOW),
              title: "VAT return due",
              color: departments.tax.color,
            },
            {
              id: "e2",
              date: new Date(NOW + 3 * 86_400_000),
              title: "Gala night",
              color: departments.events.color,
            },
          ]}
        />
        <KanbanBoard
          columns={[
            { id: "open", name: "Open", color: chartColor.warning },
            { id: "progress", name: "In progress", color: chartColor.blue },
            { id: "done", name: "Done", color: chartColor.success },
          ]}
          items={board}
          onItemsChange={setBoard}
          renderCard={(i) => (
            <span className="text-sm font-medium">{i.name}</span>
          )}
        />
      </Section>

      <Section id="documents" title="Documents">
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <DocumentViewer fileName="INV-2026-0412.pdf" className="h-[520px]">
            <PaperDocument>
              <div className="flex justify-between">
                <Logo />
                <QrCode value="https://pec.rw/verify/INV-2026-0412" size={72} />
              </div>
              <h1 className="mt-8 text-2xl font-semibold">Invoice</h1>
              <TotalRow label="Total due" amount={2183000} double unit />
            </PaperDocument>
          </DocumentViewer>
          <AttachmentList
            items={[
              { id: "1", name: "receipt.jpg", size: 412000 },
              { id: "2", name: "contract.pdf", size: 1_240_000, href: "#" },
            ]}
            onRemove={() => {}}
          />
        </div>
      </Section>

      <Section id="overlays" title="Overlays & bars">
        <Row>
          <Button variant="outline" onClick={() => setPanel(true)}>
            Side panel
          </Button>
          <Button variant="outline" onClick={() => setModal(true)}>
            Modal
          </Button>
          <Button variant="outline" onClick={() => setConfirm(true)}>
            Confirm (type to confirm)
          </Button>
          <Button variant="outline" onClick={() => setDirty(true)}>
            Unsaved bar
          </Button>
        </Row>
        <StickyFooterBar summary="Total 2,183,000 RWF">
          <Button variant="outline">Save draft</Button>
          <Button>Send invoice</Button>
        </StickyFooterBar>
      </Section>

      <Section id="states" title="States">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[
            <EmptyState
              key="e"
              title="No invoices yet"
              description="Invoices you send show up here."
              action={<Button>New invoice</Button>}
            />,
            <ErrorState key="er" onRetry={() => {}} />,
            <NoAccess key="n" owner="Diane" />,
            <OfflineState key="o" />,
            <ProcessingState
              key="p"
              title="Importing 248 rows"
              progress={<ProgressBar value={0.4} />}
            />,
            <SuccessReceipt
              key="s"
              title="Paid"
              description="1,850,000 RWF via MTN MoMo"
            >
              <MoneyRow label="Fee" amount={0} />
            </SuccessReceipt>,
          ].map((n, i) => (
            <div key={i} className="rounded-card border border-line bg-surface shadow-xs">
              {n}
            </div>
          ))}
        </div>
      </Section>

      <SectionsShowcase />

      <SidePanel
        open={panel}
        onOpenChange={setPanel}
        title="INV-2026-0412"
        description="Kigali Heights Ltd"
        footer={
          <>
            <Button variant="outline" onClick={() => setPanel(false)}>
              Close
            </Button>
            <Button>Record payment</Button>
          </>
        }
      >
        <DetailGrid>
          <KeyValueRow label="Amount">
            <Money amount={1850000} unit />
          </KeyValueRow>
          <KeyValueRow label="Status">
            <Chip tone="success" dot>
              Paid
            </Chip>
          </KeyValueRow>
        </DetailGrid>
      </SidePanel>
      <Modal
        open={modal}
        onOpenChange={setModal}
        title="Transfer money"
        footer={<Button onClick={() => setModal(false)}>Transfer</Button>}
      >
        <MoneyField
          value={amount}
          onChange={setAmount}
          size="xl"
          quickAmounts={[100000, 500000]}
        />
      </Modal>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete tenant?"
        description="This removes 14 invoices from reports."
        confirmLabel="Delete tenant"
        danger
        confirmText="DELETE"
        onConfirm={() => setConfirm(false)}
      />
      <UnsavedChangesBar
        show={dirty}
        onDiscard={() => setDirty(false)}
        onSave={() => setDirty(false)}
      />
      <BulkActionBar
        count={Object.values(selection).filter(Boolean).length}
        onClear={() => setSelection({})}
      >
        <Button size="sm">Approve</Button>
      </BulkActionBar>
    </div>
  );
}
