"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlarmClockIcon,
  BellIcon,
  CircleAlertIcon,
  FileTextIcon,
  LogOutIcon,
  PlusIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { RowSelectionState } from "@tanstack/react-table";
import { useCan } from "@/components/auth/session";
import { BulkActionBar } from "@/components/blocks/bars";
import { KpiCard, KpiRow } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { EmptyState, NoResultsState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { SendRemindersModal } from "@/components/sections/shared/payments";
import { ActionMenu, type ActionItem } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { PersonCell } from "@/components/ui/rows";
import { Skeleton } from "@/components/ui/skeleton";
import { realEstateApi, useQuery } from "@/data/api";
import { formatCompactRWF, formatRWF } from "@/lib/format";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { EndLeasePanel, RenewLeaseModal } from "./lease-actions";
import { LeasePeriodCell, TenancyChip } from "./status";
import { maskPhone, UnitPanel } from "./unit-panel";

type Row = Awaited<ReturnType<typeof realEstateApi.listTenancies>>[number];
const TABS = [
  "all",
  "active",
  "overdue",
  "ending",
  "upcoming",
  "ended",
] as const;
type Tab = (typeof TABS)[number];
const SORTS = ["end", "balance", "name", "rent"] as const;
type Sort = (typeof SORTS)[number];

const running = (r: Row) => r.status !== "upcoming" && r.status !== "ended";
const inTab: Record<Tab, (r: Row) => boolean> = {
  all: () => true,
  active: running,
  overdue: (r) => r.status === "overdue" || r.status === "partial",
  ending: (r) => r.status === "ending" || r.status === "notice",
  upcoming: (r) => r.status === "upcoming",
  ended: (r) => r.status === "ended",
};

const SPEC = {
  tab: { ...parseAsEnum(TABS), default: "all" as Tab },
  q: { ...parseAsString, default: "" },
  property: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  sort: { ...parseAsEnum(SORTS), default: "end" as Sort },
  renew: { ...parseAsString, default: "" },
  end: { ...parseAsString, default: "" },
  at: { ...parseAsString, default: "" },
  unit: { ...parseAsString, default: "" },
  pay: { ...parseAsString, default: "" },
};
const col = createColumnHelper<typeof dataTableFeatures, Row>();

/** S14 /real-estate/tenants: one row per lease, with balances, lease progress and the next action. */
export function TenantsList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => realEstateApi.listTenancies(), []);
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [remind, setRemind] = useState<Row[]>();

  const all = useMemo(() => data.data ?? [], [data.data]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        TABS.map((t) => [t, all.filter(inTab[t]).length]),
      ) as Record<Tab, number>,
    [all],
  );
  const rows = useMemo(() => {
    const needle = q.q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "");
    return all
      .filter(inTab[q.tab])
      .filter((r) => !q.property.length || q.property.includes(r.property.slug))
      .filter(
        (r) =>
          !needle ||
          [r.tenant.name, r.unit.label, r.property.name, r.lease.ref].some(
            (x) => x.toLowerCase().includes(needle),
          ) ||
          (digits.length >= 3 &&
            (r.tenant.contact.phone ?? "").replace(/\D/g, "").includes(digits)),
      )
      .sort((a, b) =>
        q.sort === "balance"
          ? b.owed - a.owed
          : q.sort === "name"
            ? a.tenant.name.localeCompare(b.tenant.name)
            : q.sort === "rent"
              ? b.lease.rent - a.lease.rent
              : // Lease end: running leases soonest first, ended ones last.
                Number(a.status === "ended") - Number(b.status === "ended") ||
                a.lease.end.localeCompare(b.lease.end),
      );
  }, [all, q.tab, q.property, q.q, q.sort]);

  const live = all.filter(running);
  const overdue = all.filter(inTab.overdue);
  const ending = all.filter(inTab.ending);
  const deposits = live.reduce((s, r) => s + r.deposit, 0);
  const byRef = (ref: string) => all.find((r) => r.lease.ref === ref);
  const renewRow = q.renew ? byRef(q.renew) : undefined;
  const endRow = q.end ? byRef(q.end) : undefined;
  const selected = rows.filter((r) => selection[r.lease.id]);

  const menu = (r: Row): ActionItem[] => {
    const items: ActionItem[] = [
      {
        label: "Open tenant",
        icon: <UserIcon />,
        onSelect: () => router.push(`/real-estate/tenants/${r.tenant.slug}`),
      },
      {
        label: "Open lease",
        icon: <FileTextIcon />,
        onSelect: () => router.push(`/real-estate/leases/${r.lease.ref}`),
      },
    ];
    if (r.status === "ended") return items;
    if (canCreate)
      items.push("separator", {
        label: "Record payment",
        icon: <WalletIcon />,
        onSelect: () => pay(r),
      });
    if (canEdit && r.overdue)
      items.push({
        label: "Send reminder",
        icon: <BellIcon />,
        onSelect: () => setRemind([r]),
      });
    if (canEdit && r.status !== "upcoming") {
      items.push("separator");
      if (r.status !== "notice" && r.status !== "renewed")
        items.push({
          label: "Renew lease",
          icon: <RefreshCwIcon />,
          onSelect: () => setQ({ renew: r.lease.ref }),
        });
      if (r.status !== "notice")
        items.push({
          label: "Give notice / end lease",
          icon: <LogOutIcon />,
          onSelect: () => setQ({ end: r.lease.ref }),
          danger: true,
        });
    }
    return items;
  };
  const pay = (r: Row) =>
    setQ({ at: r.property.slug, unit: r.unit.label, pay: "1" }, "push");
  const next = (r: Row) =>
    r.status === "overdue" || r.status === "partial" ? (
      canCreate ? (
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => (e.stopPropagation(), pay(r))}
        >
          Record payment
        </Button>
      ) : null
    ) : r.status === "ending" && canEdit ? (
      <Button
        size="sm"
        variant="outline"
        onClick={(e) => (e.stopPropagation(), setQ({ renew: r.lease.ref }))}
      >
        Renew
      </Button>
    ) : r.status === "upcoming" && r.owed && canCreate ? (
      <Button
        size="sm"
        variant="outline"
        onClick={(e) => (e.stopPropagation(), pay(r))}
      >
        Take deposit
      </Button>
    ) : (
      <span className="text-ink-4" aria-label="No action needed">
        –
      </span>
    );
  const balance = (r: Row) =>
    r.status === "upcoming" && r.owed ? (
      <span className="text-right">
        <span className="block tabular-nums">{formatRWF(r.owed)}</span>
        <span className="text-xs text-ink-4">Due at move-in</span>
      </span>
    ) : (
      <span
        className={`font-semibold tabular-nums ${r.overdue ? "text-danger" : r.owed ? "" : "text-ink-4"}`}
      >
        {r.owed ? formatRWF(r.owed) : "0"}
      </span>
    );

  const columns = col.columns([
    col.accessor((r) => r.tenant.name, {
      id: "tenant",
      header: "Tenant",
      cell: (c) => (
        <PersonCell
          name={c.getValue()}
          meta={
            maskPhone(c.row.original.tenant.contact.phone) ??
            c.row.original.tenant.kind
          }
        />
      ),
    }),
    col.accessor((r) => `${r.property.name} ${r.unit.label}`, {
      id: "unit",
      header: "Property / unit",
      cell: (c) => (
        <span className="block min-w-32">
          <Link
            href={`/real-estate/properties/${c.row.original.property.slug}`}
            onClick={(e) => e.stopPropagation()}
            className="hover:underline"
          >
            {c.row.original.property.name}
          </Link>
          <span className="block text-xs text-ink-4">
            {c.row.original.unit.label}
          </span>
        </span>
      ),
    }),
    col.accessor((r) => r.lease.rent, {
      id: "rent",
      header: "Rent / month",
      cell: (c) => (
        <span className="tabular-nums">{formatRWF(c.getValue())}</span>
      ),
      meta: { numeric: true, hideBelow: "md" },
    }),
    col.accessor((r) => r.lease.end, {
      id: "period",
      header: "Lease period",
      cell: (c) => <LeasePeriodCell lease={c.row.original.lease} />,
      meta: { hideBelow: "lg" },
    }),
    col.accessor("owed", {
      header: "Balance",
      cell: (c) => balance(c.row.original),
      meta: { numeric: true },
    }),
    col.accessor("status", {
      header: "Status",
      cell: (c) => <TenancyChip status={c.getValue()} />,
    }),
    col.display({
      id: "next",
      header: "Next action",
      cell: (c) => next(c.row.original),
      meta: { hideBelow: "xl" },
    }),
    col.display({
      id: "menu",
      header: () => <span className="sr-only">Actions</span>,
      cell: (c) => (
        <span onClick={(e) => e.stopPropagation()}>
          <ActionMenu
            items={menu(c.row.original)}
            label={`Actions for ${c.row.original.tenant.name}`}
          />
        </span>
      ),
    }),
  ]);

  const kpi = (tab: Tab) => `/real-estate/tenants?tab=${tab}`;
  return (
    <>
      <ListPage
        title="Tenants & leases"
        count={data.data ? all.length : undefined}
        description={
          data.data
            ? `${live.length} running leases · ${overdue.length} overdue · ${ending.length} ending within 60 days`
            : "Every lease, who owes and whose lease ends"
        }
        actions={
          <>
            <ExportMenu
              title="Tenants and leases"
              module="real-estate"
              noun="leases"
              rows={rows}
              columns={[
                { header: "Tenant", value: (r) => r.tenant.name },
                { header: "Phone", value: (r) => r.tenant.contact.phone ?? "" },
                { header: "Property", value: (r) => r.property.name },
                { header: "Unit", value: (r) => r.unit.label },
                { header: "Lease", value: (r) => r.lease.ref },
                { header: "Start", value: (r) => r.lease.start },
                { header: "End", value: (r) => r.lease.end },
                { header: "Rent", value: (r) => r.lease.rent },
                { header: "Balance", value: (r) => r.owed },
                { header: "Status", value: (r) => r.status },
              ]}
            />
            {canCreate ? (
              <Button asChild>
                <Link href="/real-estate/leases/new">
                  <PlusIcon /> New tenant
                </Link>
              </Button>
            ) : null}
          </>
        }
        kpis={
          data.data ? (
            <KpiRow>
              <KpiCard
                label="Running leases"
                icon={<UsersIcon />}
                value={live.length}
                format={String}
                href={kpi("active")}
                sub={`${counts.upcoming} starting soon`}
              />
              <KpiCard
                label="Overdue"
                icon={<CircleAlertIcon />}
                tone={overdue.length ? "danger" : undefined}
                value={overdue.length}
                format={String}
                sub={`${formatCompactRWF(overdue.reduce((s, r) => s + r.overdue, 0))} RWF owed`}
                href={kpi("overdue")}
              />
              <KpiCard
                label="Ending within 60 days"
                icon={<AlarmClockIcon />}
                value={ending.length}
                format={String}
                sub={`${all.filter((r) => r.status === "notice").length} with notice given`}
                href={kpi("ending")}
              />
              <KpiCard
                label="Deposits held"
                icon={<ShieldCheckIcon />}
                value={formatCompactRWF(deposits)}
                unit="RWF"
                valueTitle={formatRWF(deposits, true)}
                sub="On running leases"
              />
            </KpiRow>
          ) : (
            <KpiRow>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[104px] rounded-card" />
              ))}
            </KpiRow>
          )
        }
        toolbar={
          <ListToolbar
            chips={{
              value: q.tab,
              onChange: (tab) => (setQ({ tab }), setSelection({})),
              options: [
                { value: "all", label: "All", count: counts.all },
                { value: "active", label: "Running", count: counts.active },
                {
                  value: "overdue",
                  label: "Overdue",
                  count: counts.overdue,
                  tone: counts.overdue ? "warning" : undefined,
                },
                { value: "ending", label: "Ending soon", count: counts.ending },
                {
                  value: "upcoming",
                  label: "Starting soon",
                  count: counts.upcoming,
                },
                { value: "ended", label: "Ended", count: counts.ended },
              ],
            }}
            search={{
              value: q.q,
              onChange: (v) => setQ({ q: v }),
              placeholder: "Name, phone or unit",
            }}
            filters={[
              {
                key: "property",
                label: "Property",
                value: q.property,
                onChange: (property) => setQ({ property }),
                options: [
                  ...new Map(
                    all.map((r) => [r.property.slug, r.property.name]),
                  ).entries(),
                ]
                  .sort((a, b) => a[1].localeCompare(b[1]))
                  .map(([value, label]) => ({ value, label })),
              },
            ]}
            sort={{
              value: q.sort,
              onChange: (sort) => setQ({ sort }),
              options: [
                { value: "end", label: "Lease end" },
                { value: "balance", label: "Balance" },
                { value: "rent", label: "Rent" },
                { value: "name", label: "Name" },
              ],
            }}
            resultCount={data.data ? rows.length : undefined}
            noun="leases"
          />
        }
        error={data.error && !data.data ? data.error : undefined}
        onRetry={data.retry}
        bulkBar={
          selected.length ? (
            <BulkActionBar
              count={selected.length}
              onClear={() => setSelection({})}
            >
              {canEdit ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRemind(selected.filter((r) => r.overdue))}
                  disabled={!selected.some((r) => r.overdue)}
                >
                  <BellIcon /> Send reminders
                </Button>
              ) : null}
            </BulkActionBar>
          ) : undefined
        }
      >
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(r) => r.lease.id}
          loading={data.loading && !data.data}
          onRowClick={(r) =>
            router.push(`/real-estate/tenants/${r.tenant.slug}`)
          }
          selection={canEdit ? selection : undefined}
          onSelectionChange={canEdit ? setSelection : undefined}
          rowTone={(r) => (r.status === "overdue" ? "danger" : undefined)}
          pageSize={25}
          caption="Tenants and leases"
          empty={
            all.length === 0 ? (
              <EmptyState
                icon={<UsersIcon />}
                title="No tenants yet"
                description="Add the first lease to start collecting rent."
                action={
                  canCreate ? (
                    <Button asChild>
                      <Link href="/real-estate/leases/new">New tenant</Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : q.tab === "overdue" && !q.q && !q.property.length ? (
              <EmptyState
                icon={<CircleAlertIcon />}
                title="Nobody is overdue. Nice."
                description="Overdue rent shows here the day after it's due."
              />
            ) : (
              <NoResultsState
                icon={<UsersIcon />}
                title="No tenants match these filters."
                onClear={() => setQ({ q: null, property: null, tab: null })}
              />
            )
          }
          mobileCard={(r) => (
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-3">
                <PersonCell
                  name={r.tenant.name}
                  meta={`${r.property.name} · ${r.unit.label}`}
                />
                <span className="text-right">{balance(r)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <TenancyChip status={r.status} />
                <span className="text-xs text-ink-4 tabular-nums">
                  {formatRWF(r.lease.rent)} / month
                </span>
              </div>
              <LeasePeriodCell lease={r.lease} />
            </div>
          )}
        />
      </ListPage>
      {renewRow ? (
        <RenewLeaseModal
          lease={renewRow.lease}
          tenantName={renewRow.tenant.name}
          onClose={() => setQ({ renew: null })}
        />
      ) : null}
      {endRow ? (
        <EndLeasePanel
          lease={endRow.lease}
          tenantName={endRow.tenant.name}
          onClose={() => setQ({ end: null })}
        />
      ) : null}
      {remind ? (
        <SendRemindersModal
          open
          onOpenChange={(o) => !o && setRemind(undefined)}
          recipients={remind.map((r) => ({
            id: r.lease.id,
            name: r.tenant.name,
            phone: r.tenant.contact.phone,
            email: r.tenant.contact.email,
            amount: r.overdue,
            daysLate: r.daysLate,
          }))}
          onSend={(ids, ch, msg) =>
            realEstateApi.sendRentReminders(ids, ch, msg)
          }
        />
      ) : null}
      {q.at && q.unit ? (
        <UnitPanel
          key={`${q.at}/${q.unit}`}
          propertySlug={q.at}
          unitLabel={q.unit}
          pay={q.pay === "1"}
          onPayChange={(p) => setQ({ pay: p ? "1" : null })}
          onClose={() => setQ({ at: null, unit: null, pay: null })}
        />
      ) : null}
    </>
  );
}
