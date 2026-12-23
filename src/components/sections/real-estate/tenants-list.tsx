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
import { useState } from "react";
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
import { useCursorList } from "@/hooks/use-cursor-list";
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
/** Column ids, so the toolbar and the table headers share `?sort=`. */
const SORTS = ["period", "-owed", "tenant", "-rent"] as const;

const SPEC = {
  tab: { ...parseAsEnum(TABS), default: "all" as Tab },
  q: { ...parseAsString, default: "" },
  property: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  sort: { ...parseAsString, default: "" },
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
  const filters = { tab: q.tab, q: q.q.trim() || undefined, property: q.property.join(",") || undefined };
  const data = useCursorList(realEstateApi.pageTenancies, filters, 25);
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [remind, setRemind] = useState<Row[]>();

  const rows = data.table.data;
  const counts = data.data?.counts;
  const stats = data.data?.summary;
  // `?renew=` / `?end=` can point at a lease that is not on this page.
  const linked = useQuery(
    async () => (q.renew || q.end ? (await realEstateApi.pageTenancies({ q: q.renew || q.end, limit: 5 })).items : []),
    [q.renew, q.end],
  );
  const byRef = (ref: string) => linked.data?.find((r) => r.lease.ref === ref);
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
        count={stats?.leases}
        description={
          stats
            ? `${stats.running} running leases · ${stats.overdue.count} overdue · ${stats.ending} ending within 60 days`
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
          stats ? (
            <KpiRow>
              <KpiCard
                label="Running leases"
                icon={<UsersIcon />}
                value={stats.running}
                format={String}
                href={kpi("active")}
                sub={`${stats.upcoming} starting soon`}
              />
              <KpiCard
                label="Overdue"
                icon={<CircleAlertIcon />}
                tone={stats.overdue.count ? "danger" : undefined}
                value={stats.overdue.count}
                format={String}
                sub={`${formatCompactRWF(stats.overdue.amount)} RWF owed`}
                href={kpi("overdue")}
              />
              <KpiCard
                label="Ending within 60 days"
                icon={<AlarmClockIcon />}
                value={stats.ending}
                format={String}
                sub={`${stats.notice} with notice given`}
                href={kpi("ending")}
              />
              <KpiCard
                label="Deposits held"
                icon={<ShieldCheckIcon />}
                value={formatCompactRWF(stats.deposit)}
                unit="RWF"
                valueTitle={formatRWF(stats.deposit, true)}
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
                { value: "all", label: "All", count: counts?.all },
                { value: "active", label: "Running", count: counts?.active },
                {
                  value: "overdue",
                  label: "Overdue",
                  count: counts?.overdue,
                  tone: counts?.overdue ? "warning" : undefined,
                },
                { value: "ending", label: "Ending soon", count: counts?.ending },
                {
                  value: "upcoming",
                  label: "Starting soon",
                  count: counts?.upcoming,
                },
                { value: "ended", label: "Ended", count: counts?.ended },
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
                options: (stats?.properties ?? []).map((p) => ({ value: p.slug, label: p.name })),
              },
            ]}
            sort={{
              value: (SORTS as readonly string[]).includes(q.sort) ? (q.sort as (typeof SORTS)[number]) : "period",
              onChange: (sort) => setQ({ sort }),
              options: [
                { value: "period", label: "Lease end" },
                { value: "-owed", label: "Balance" },
                { value: "-rent", label: "Rent" },
                { value: "tenant", label: "Name" },
              ],
            }}
            resultCount={data.total}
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
          views="tenants"
          exportName="Tenants"
          {...data.table}
          columns={columns}
          getRowId={(r) => r.lease.id}
          onRowClick={(r) =>
            router.push(`/real-estate/tenants/${r.tenant.slug}`)
          }
          selection={canEdit ? selection : undefined}
          onSelectionChange={canEdit ? setSelection : undefined}
          rowTone={(r) => (r.status === "overdue" ? "danger" : undefined)}
          caption="Tenants and leases"
          empty={
            stats?.leases === 0 ? (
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
