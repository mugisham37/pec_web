"use client";

import { useOpsDb } from "@/data/api/ops-db";
import {
  BarChart3Icon,
  BuildingIcon,
  CalendarPlusIcon,
  CalendarRangeIcon,
  ClipboardListIcon,
  FileTextIcon,
  KeyRoundIcon,
  LandmarkIcon,
  ListChecksIcon,
  PackageIcon,
  PackagePlusIcon,
  ReceiptIcon,
  ScaleIcon,
  ScanLineIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  TicketIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { KpiCard, KpiRow } from "@/components/blocks/cards";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/blocks/states";
import { DashboardGrid } from "@/components/patterns";
import { DecisionQueue } from "@/components/sections/shared/approvals";
import {
  AlertList,
  DeadlineList,
  NeedsAttentionList,
  QuickActionCard,
} from "@/components/sections/shared/lists";
import { Chip } from "@/components/ui/chip";
import { DeltaChip } from "@/components/ui/indicators";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { complianceApi, ecommerceApi, homeApi, operationsApi, realEstateApi, useQuery } from "@/data/api";
import { getOnboarding, setOnboarding } from "@/data/auth";
import { addDays, now, today } from "@/data/clock";
import { taxHref, taxLabel } from "@/data/selectors/company";
import {
  greeting,
  myWorkPlan,
  type HomeRange,
  type PanelId,
  type QuickActionId,
} from "@/data/selectors/home";
import { formatRWF } from "@/lib/format";
import { parseAsBoolean, parseAsEnum, useQueryState } from "@/lib/url-state";
import { LogTaskModal, TwoStepSetupModal } from "./modals";
import {
  MyRequestsPanel,
  MyTasksPanel,
  RecentActivityPanel,
  UpcomingEventsPanel,
} from "./panels";
import { SetupRows, setupSteps, TourModal, WelcomeModal } from "./welcome";
import { SetupResumeCard } from "@/components/sections/setup/setup-done";
import { Panel } from "@/components/blocks/cards";
import { Button } from "@/components/ui/button";

type Action = {
  icon: LucideIcon;
  title: string;
  description: string;
  href?: string;
};
const ACTIONS: Record<QuickActionId, Action> = {
  sell: {
    icon: TicketIcon,
    title: "Sell ticket",
    description: "Box office sale",
    href: "/events/sell",
  },
  "check-in": {
    icon: ScanLineIcon,
    title: "Open check-in",
    description: "Scan at the gate",
  },
  "request-funds": {
    icon: WalletIcon,
    title: "Request funds",
    description: "New requisition",
    href: "/requisitions/new",
  },
  "log-task": {
    icon: CalendarPlusIcon,
    title: "Log event task",
    description: "Add to a checklist",
  },
  "new-event": {
    icon: CalendarRangeIcon,
    title: "Create event",
    description: "Set up tickets and budget",
    href: "/events/new",
  },
  approvals: {
    icon: ShieldCheckIcon,
    title: "Review approvals",
    description: "Decide what's waiting",
    href: "/approvals",
  },
  "record-rent": {
    icon: WalletIcon,
    title: "Record rent",
    description: "Cash, MoMo or bank",
    href: "/real-estate/rent",
  },
  "report-issue": {
    icon: WrenchIcon,
    title: "Log maintenance",
    description: "Report a repair",
    href: "/real-estate/maintenance",
  },
  "new-lease": {
    icon: KeyRoundIcon,
    title: "New lease",
    description: "Assign a unit",
    href: "/real-estate/leases/new",
  },
  "add-property": {
    icon: BuildingIcon,
    title: "Add property",
    description: "Units and landlord",
    href: "/real-estate/properties/new",
  },
  "new-order": {
    icon: ShoppingCartIcon,
    title: "New order",
    description: "Walk-in or phone",
    href: "/ecommerce/orders/new",
  },
  products: {
    icon: PackageIcon,
    title: "Products",
    description: "Prices and stock",
    href: "/ecommerce/products",
  },
  "receive-stock": {
    icon: PackagePlusIcon,
    title: "Receive stock",
    description: "From a purchase order",
    href: "/ecommerce/purchases",
  },
  dashboard: {
    icon: BarChart3Icon,
    title: "Company dashboard",
    description: "Every unit at a glance",
    href: "/dashboard",
  },
  reports: {
    icon: FileTextIcon,
    title: "Reports",
    description: "P&L, budgets, taxes",
    href: "/reports",
  },
  accounts: {
    icon: LandmarkIcon,
    title: "Cash & accounts",
    description: "Bank, MoMo, petty cash",
    href: "/finance/accounts",
  },
  "new-invoice": {
    icon: ReceiptIcon,
    title: "New invoice",
    description: "Bill a customer",
    href: "/finance/invoices/new",
  },
  bills: {
    icon: ClipboardListIcon,
    title: "Pay bills",
    description: "Approved and due",
    href: "/finance/bills",
  },
  reconcile: {
    icon: ScaleIcon,
    title: "Reconcile",
    description: "Match bank lines",
    href: "/finance/reconciliation",
  },
  taxes: {
    icon: ScrollTextIcon,
    title: "Taxes",
    description: "VAT, PAYE, deadlines",
    href: "/taxes",
  },
  transactions: {
    icon: ListChecksIcon,
    title: "Transactions",
    description: "Money in and out",
    href: "/finance/transactions",
  },
  invite: {
    icon: UserPlusIcon,
    title: "Invite person",
    description: "Add staff with a role",
    href: "/settings/users?invite=1",
  },
  roles: {
    icon: UsersIcon,
    title: "Roles",
    description: "Who can do what",
    href: "/settings/roles",
  },
  "approval-rules": {
    icon: ShieldCheckIcon,
    title: "Approval rules",
    description: "Limits and steps",
    href: "/settings/approval-rules",
  },
  "audit-log": {
    icon: ScrollTextIcon,
    title: "Audit log",
    description: "Every change, by whom",
    href: "/audit-log",
  },
  contracts: {
    icon: FileTextIcon,
    title: "Contracts",
    description: "Terms and renewals",
    href: "/contracts",
  },
};
const NARROW: PanelId[] = [
  "events",
  "leases",
  "stock",
  "deadlines",
  "people",
  "activity",
];
const RANGES: { value: HomeRange; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "Last 30 days" },
];

/** S06 My work: greeting, quick actions, KPIs and panels configured per role and department (myWorkPlan). */
export function MyWorkPage() {
  const { user } = useSession();
  const db = useOpsDb("home");
  const [range, setRange] = useQueryState("range", {
    ...parseAsEnum(RANGES.map((r) => r.value)),
    default: "week",
  });
  const [welcome, setWelcome] = useQueryState("welcome", { ...parseAsBoolean, default: false });
  const [tour, setTour] = useState(false);
  const [logTask, setLogTask] = useState(false);
  const [twoStep, setTwoStep] = useState(false);
  const [, bump] = useState(0);
  const kpis = useQuery(() => homeApi.getMyKpis(range), [range, user?.id]);
  const tasks = useQuery(() => homeApi.listMyTasks(), [user?.id]);
  if (!user) return null;

  const plan = myWorkPlan(user);
  const nextEvent = db.events
    .filter((e) => e.startsAt >= now().toISOString() && e.status === "on-sale")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const dueToday = (tasks.data ?? []).filter(
    (t) => !t.done && t.due <= today(),
  ).length;
  const hour = Number(
    now().toLocaleString("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Kigali",
    }),
  );
  const dateLine = now().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Kigali",
  });
  const onboarding = getOnboarding(user.id);
  const steps = setupSteps(user, !!onboarding.profileDone);
  const showSetup =
    !!onboarding.welcomeSeenAt &&
    !onboarding.checklistHidden &&
    steps.some((s) => !s.done) &&
    !welcome;

  const actionHref = (id: QuickActionId) =>
    id === "check-in"
      ? nextEvent
        ? `/events/${nextEvent.slug}/check-in`
        : "/events/list"
      : ACTIONS[id].href;
  const panel = (id: PanelId) => {
    switch (id) {
      case "decisions":
        return <DecisionsPanel key={id} />;
      case "tasks":
        return <MyTasksPanel key={id} />;
      case "events":
        return <UpcomingEventsPanel key={id} />;
      case "requests":
        return <MyRequestsPanel key={id} />;
      case "activity":
        return <RecentActivityPanel key={id} />;
      case "leases":
        return <LeasesPanel key={id} />;
      case "stock":
        return <StockPanel key={id} />;
      case "deadlines":
        return <TaxDeadlinesPanel key={id} />;
      case "people":
        return <PeoplePanel key={id} />;
    }
  };
  const wide = plan.panels.filter((p) => !NARROW.includes(p));
  const narrow = plan.panels.filter((p) => NARROW.includes(p));

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-ink md:text-[34px]">
            {greeting(hour)}, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-ink-3" aria-live="polite">
            {dateLine}
            {tasks.data
              ? ` · ${dueToday ? `You have ${dueToday} thing${dueToday === 1 ? "" : "s"} to do today.` : "Nothing due today."}`
              : ""}
          </p>
        </div>
        <Select value={range} onValueChange={(v) => setRange(v as HomeRange)}>
          <SelectTrigger aria-label="KPI period" className="w-36 bg-surface">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {RANGES.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>
      <SetupResumeCard />

      {showSetup ? (
        <Panel
          title={`Finish setting up · ${steps.filter((s) => s.done).length} of ${steps.length} done`}
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => (
                setOnboarding(user.id, { checklistHidden: true }),
                bump((n) => n + 1)
              )}
            >
              Hide
            </Button>
          }
        >
          <SetupRows
            steps={steps}
            onProfile={() => (
              setOnboarding(user.id, { profileDone: true }),
              bump((n) => n + 1)
            )}
            onTwoStep={() => setTwoStep(true)}
          />
        </Panel>
      ) : null}

      <nav
        aria-label="Quick actions"
        className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-4"
      >
        {plan.actions.map((id) => {
          const a = ACTIONS[id];
          return (
            <div
              key={id}
              className="min-w-[200px] shrink-0 snap-start md:min-w-0"
            >
              <QuickActionCard
                icon={<a.icon />}
                title={a.title}
                description={a.description}
                href={id === "log-task" ? undefined : actionHref(id)}
                onClick={id === "log-task" ? () => setLogTask(true) : undefined}
              />
            </div>
          );
        })}
      </nav>

      {kpis.error ? (
        <ErrorState
          className="rounded-card border border-line bg-surface py-6"
          title="Couldn't load your numbers."
          onRetry={kpis.retry}
        />
      ) : (
        <KpiRow className="max-sm:grid-cols-2 max-sm:gap-3">
          {kpis.data
            ? kpis.data.map((k) => (
                <KpiCard
                  key={k.id}
                  label={k.label}
                  value={k.value}
                  format={
                    k.money
                      ? (n) => formatRWF(n)
                      : (n) => n.toLocaleString("en-US")
                  }
                  unit={k.money ? "RWF" : undefined}
                  href={k.href}
                  delta={
                    k.delta !== undefined ? (
                      <DeltaChip value={k.delta} />
                    ) : undefined
                  }
                  sub={k.sub ?? (k.delta !== undefined ? k.vs : undefined)}
                  trend={k.trend && k.trend.some(Boolean) ? k.trend : undefined}
                  footer={
                    k.flag ? (
                      <Chip tone="warning" dot className="self-start">
                        {k.flag}
                      </Chip>
                    ) : undefined
                  }
                />
              ))
            : Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-[132px] rounded-card" />
              ))}
        </KpiRow>
      )}

      <DashboardGrid>
        <DashboardGrid.Item span={7} className="flex flex-col gap-5 md:gap-6">
          {wide.map(panel)}
        </DashboardGrid.Item>
        <DashboardGrid.Item span={5} className="flex flex-col gap-5 md:gap-6">
          {narrow.map(panel)}
        </DashboardGrid.Item>
      </DashboardGrid>

      <WelcomeModal
        open={welcome}
        onClose={() => setWelcome(null)}
        onTour={() => setTour(true)}
      />
      <TourModal open={tour} onOpenChange={setTour} />
      <LogTaskModal open={logTask} onOpenChange={setLogTask} />
      <TwoStepSetupModal
        open={twoStep}
        onOpenChange={setTwoStep}
        onDone={() => bump((n) => n + 1)}
      />
    </div>
  );
}

function DecisionsPanel() {
  const q = useQuery(() => operationsApi.listMyApprovals(), []);
  return (
    <DecisionQueue
      approvals={q.data}
      loading={q.loading && !q.data}
      error={q.error ? "Couldn't load your approvals." : null}
      onRetry={q.retry}
    />
  );
}

function LeasesPanel() {
  const db = useOpsDb("home");
  const q = useQuery(() => realEstateApi.getExpiringLeases(60), []);
  const items = q.data?.map((l) => {
    const unit = db.units.find((u) => u.id === l.unitId);
    const prop = db.properties.find((p) => p.id === unit?.propertyId);
    return {
      id: l.id,
      title: db.tenants.find((t) => t.id === l.tenantId)?.name ?? l.ref,
      meta: `${prop?.name ?? ""} · Unit ${unit?.label ?? ""}`,
      date: l.end,
      href: `/real-estate/leases/${l.ref}`,
    };
  });
  return (
    <DeadlineList
      title="Leases ending soon"
      items={items}
      limit={5}
      viewAllHref="/real-estate/rent"
      loading={q.loading && !q.data}
      error={q.error ? "Couldn't load leases." : null}
      onRetry={q.retry}
    />
  );
}

function StockPanel() {
  const q = useQuery(() => ecommerceApi.listProducts(), []);
  const items = q.data
    ?.filter((p) => p.state !== "in-stock")
    .sort((a, b) => a.available - b.available)
    .slice(0, 5)
    .map((p) => ({
      id: p.product.id,
      tone: p.state === "out" ? ("danger" as const) : ("warning" as const),
      title: p.product.name,
      description:
        p.state === "out"
          ? "Out of stock"
          : `${p.available} left · reorder at ${p.product.lowStockAt}`,
      action: { label: "Reorder", href: "/ecommerce/purchases" },
    }));
  return (
    <AlertList
      title="Low stock"
      items={items}
      loading={q.loading && !q.data}
      error={q.error ? "Couldn't load stock." : null}
      onRetry={q.retry}
    />
  );
}

function TaxDeadlinesPanel() {
  const q = useQuery(() => complianceApi.listTaxReturns(), []);
  const items = q.data
    ?.filter(
      (r) =>
        r.taxReturn.status !== "paid" &&
        r.taxReturn.dueDate <= addDays(today(), 60),
    )
    .map((r) => ({
      id: r.taxReturn.id,
      title: taxLabel(r.taxReturn),
      date: r.taxReturn.dueDate,
      amount: r.amount,
      meta: r.taxReturn.status === "filed" ? "Filed, not paid" : "Estimate",
      href: taxHref(r.taxReturn),
    }));
  return (
    <DeadlineList
      title="Tax deadlines"
      items={items}
      viewAllHref="/taxes"
      loading={q.loading && !q.data}
      error={q.error ? "Couldn't load tax deadlines." : null}
      onRetry={q.retry}
    />
  );
}

function PeoplePanel() {
  const db = useOpsDb("home");
  const failed = db.loginEvents.filter(
    (e) => !e.success && e.at.slice(0, 10) >= addDays(today(), -6),
  ).length;
  return (
    <NeedsAttentionList
      title="People and access"
      items={[
        {
          id: "invited",
          label: "Invites not accepted yet",
          count: db.users.filter((u) => u.status === "invited").length,
          href: "/settings/users?status=invited",
          tone: "warning",
        },
        {
          id: "suspended",
          label: "Suspended accounts",
          count: db.users.filter((u) => u.status === "suspended").length,
          href: "/settings/users?status=suspended",
        },
        {
          id: "no-mfa",
          label: "People without 2-step verification",
          count: db.users.filter((u) => u.status === "active" && !u.mfa).length,
          href: "/settings/users",
          tone: "warning",
        },
        {
          id: "failed",
          label: "Failed sign-ins in the last 7 days",
          count: failed,
          href: "/audit-log",
          tone: "danger",
        },
      ]}
    />
  );
}
