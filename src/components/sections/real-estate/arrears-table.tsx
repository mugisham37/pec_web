"use client";

import { createColumnHelper, type RowSelectionState } from "@tanstack/react-table";
import { BellIcon, CheckIcon, PhoneIcon, ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ComponentProps } from "react";
import { useCan } from "@/components/auth/session";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { SendRemindersModal } from "@/components/sections/shared/payments";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FilterChipGroup, FilterDropdown } from "@/components/ui/filters";
import { PersonCell } from "@/components/ui/rows";
import { realEstateApi, useQuery } from "@/data/api";
import type { AgingBucket, ArrearsRow } from "@/data/selectors";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { DaysOverdueChip } from "./status";

export type ArrearsBucket = "all" | AgingBucket;
type Bucket = ArrearsBucket;
const col = createColumnHelper<
  typeof dataTableFeatures,
  ArrearsRow & { reminded: boolean }
>();

/**
 * Overdue rent with aging tabs (1–15 / 16–30 / 30+), a property filter, bulk "Send reminders"
 * and a per-row "Record payment". Used by S08, S11 money tab, /real-estate/rent.
 */
export function ArrearsTable({
  rows,
  loading,
  error,
  onRetry,
  onRecordPayment,
  onOpen,
  showPropertyFilter = true,
  limit,
  viewAllHref,
  server,
}: {
  rows: ArrearsRow[] | undefined;
  loading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  onRecordPayment: (row: ArrearsRow) => void;
  /** Row click; defaults to the unit on its property page. */
  onOpen?: (row: ArrearsRow) => void;
  showPropertyFilter?: boolean;
  /** Show only the first N rows (overview); the rest is behind "View all". */
  limit?: number;
  viewAllHref?: string;
  /** Server-paged: `rows` is one page and the filters, counts and sort are the server's. */
  server?: {
    table: Pick<ComponentProps<typeof DataTable>, "sorting" | "onSortingChange" | "cursor">;
    bucket: Bucket;
    setBucket: (b: Bucket) => void;
    property: string[];
    setProperty: (v: string[]) => void;
    counts?: Record<string, number>;
    properties: { id: string; name: string }[];
    total: number;
    /** Every row behind the current filters. */
    everyRow: () => Promise<ArrearsRow[]>;
  };
}) {
  const router = useRouter();
  const canRecord = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const canRemind = useCan("real-estate", "edit", {
    department: "real-estate",
  });
  const [localBucket, setLocalBucket] = useState<Bucket>("all");
  const [localProps, setLocalProps] = useState<string[]>([]);
  const bucket = server?.bucket ?? localBucket;
  const setBucket = server?.setBucket ?? setLocalBucket;
  const props = server?.property ?? localProps;
  const setProps = server?.setProperty ?? setLocalProps;
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [remind, setRemind] = useState<{ ids: string[]; pool: ArrearsRow[] } | null>(null);
  const reminded = useQuery(() => realEstateApi.getRemindedLeases(), []).data;

  const all = useMemo(
    () =>
      (rows ?? []).map((r) => ({ ...r, reminded: reminded?.has(r.leaseId) ?? false })),
    [rows, reminded],
  );
  const byProp = !server && props.length
    ? all.filter((r) => props.includes(r.property.id))
    : all;
  const shown =
    server || bucket === "all" ? byProp : byProp.filter((r) => r.bucket === bucket);
  const visible = limit ? shown.slice(0, limit) : shown;
  const count = (b: AgingBucket) => server ? (server.counts?.[b] ?? 0) : byProp.filter((r) => r.bucket === b).length;
  const picked = Object.keys(selection).filter((k) => selection[k]);
  // Picked rows may sit on another server page, so fetch the whole selection first.
  const remindMany = async () => {
    try {
      const pool = server ? await server.everyRow() : all;
      setRemind({ ids: picked.length ? picked : (server ? pool : shown).map((r) => r.leaseId), pool });
    } catch (e) {
      notify.error("Couldn't load the tenants.", { description: errorText(e) });
    }
  };
  const recipients = (remind?.ids ?? [])
    .map((id) => remind!.pool.find((r) => r.leaseId === id)!)
    .filter(Boolean)
    .map((r) => ({
      id: r.leaseId,
      name: r.tenant.name,
      phone: r.tenant.contact.phone,
      email: r.tenant.contact.email,
      amount: r.balance,
      daysLate: r.daysLate,
    }));

  const columns = col.columns([
    col.accessor((r) => r.tenant.name, {
      id: "tenant",
      header: "Tenant",
      cell: (c) => (
        <PersonCell name={c.getValue()} meta={c.row.original.leaseRef} />
      ),
    }),
    col.accessor((r) => `${r.property.name} · ${r.unit.label}`, {
      id: "unit",
      header: "Property · unit",
      enableSorting: !server,
      cell: (c) => (
        <Link
          href={`/real-estate/properties/${c.row.original.property.slug}?unit=${encodeURIComponent(c.row.original.unit.label)}`}
          onClick={(e) => e.stopPropagation()}
          className="hover:underline"
        >
          {c.getValue()}
        </Link>
      ),
    }),
    col.accessor("rent", {
      header: "Monthly rent",
      enableSorting: !server,
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true, hideBelow: "xl" },
    }),
    col.accessor("balance", {
      header: "Balance due",
      cell: (c) => (
        <span className="font-semibold tabular-nums">
          {formatRWF(c.getValue(), true)}
          {c.row.original.partial ? (
            <span className="block text-xs font-normal text-ink-4">
              part paid
            </span>
          ) : null}
        </span>
      ),
      meta: { numeric: true },
    }),
    col.accessor("daysLate", {
      header: "Days overdue",
      cell: (c) => <DaysOverdueChip days={c.getValue()} />,
    }),
    col.accessor("lastPaidAt", {
      header: "Last payment",
      enableSorting: !server,
      cell: (c) =>
        c.getValue() ? formatDate(c.getValue()!, "medium") : "Never",
      meta: { hideBelow: "xl" },
    }),
    col.accessor("reminded", {
      header: "Status",
      enableSorting: !server,
      cell: (c) =>
        c.getValue() ? (
          <Chip tone="info" className="[&_svg]:size-3">
            <CheckIcon /> Reminder sent
          </Chip>
        ) : c.row.original.partial ? (
          <Chip tone="warning">Part paid</Chip>
        ) : (
          <Chip tone="danger" dot>
            Overdue
          </Chip>
        ),
      meta: { hideBelow: "lg" },
    }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: (c) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {canRecord ? (
            <Button
              size="xs"
              variant="outline"
              onClick={() => onRecordPayment(c.row.original)}
            >
              Record payment
            </Button>
          ) : null}
          <ActionMenu
            label={`More for ${c.row.original.tenant.name}`}
            items={[
              ...(c.row.original.tenant.contact.phone
                ? [
                    {
                      label: "Call tenant",
                      icon: <PhoneIcon />,
                      onSelect: () =>
                        window.open(
                          `tel:${c.row.original.tenant.contact.phone!.replace(/\s/g, "")}`,
                        ),
                    },
                  ]
                : []),
              ...(canRemind
                ? [
                    {
                      label: "Send reminder",
                      icon: <BellIcon />,
                      onSelect: () => setRemind({ ids: [c.row.original.leaseId], pool: [c.row.original] }),
                    },
                  ]
                : []),
              {
                label: "View lease",
                icon: <ReceiptIcon />,
                onSelect: () =>
                  router.push(`/real-estate/leases/${c.row.original.leaseRef}`),
              },
            ]}
          />
        </div>
      ),
    }),
  ]);

  if (error)
    return (
      <ErrorState
        title="Couldn't load overdue rent"
        description={errorText(error)}
        onRetry={onRetry}
      />
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-1 min-w-0 flex-1 overflow-x-auto px-1 [scrollbar-width:none]">
          <FilterChipGroup<Bucket>
            className="flex-nowrap"
            value={bucket}
            onChange={setBucket}
            options={[
              { value: "all", label: "All", count: server ? (server.counts?.all ?? 0) : byProp.length },
              { value: "1-15", label: "1–15 days", count: count("1-15") },
              { value: "16-30", label: "16–30 days", count: count("16-30") },
              {
                value: "30+",
                label: "30+ days",
                count: count("30+"),
                tone: count("30+") ? "warning" : undefined,
              },
            ]}
          />
        </div>
        {showPropertyFilter ? (
          <FilterDropdown
            label="Property"
            value={props}
            onChange={setProps}
            options={(server
              ? server.properties.map((p) => [p.id, p.name] as const)
              : [...new Map(all.map((r) => [r.property.id, r.property.name])).entries()]
            ).map(([value, label]) => ({ value, label }))}
          />
        ) : null}
        {canRemind ? (
          <Button
            variant="outline"
            size="sm"
            disabled={!shown.length}
            onClick={() => void remindMany()}
          >
            <BellIcon />{" "}
            {picked.length ? `Remind ${picked.length}` : "Send reminders"}
          </Button>
        ) : null}
      </div>
      <DataTable
        views="arrears"
        exportName="Arrears"
        {...server?.table}
        data={visible}
        columns={columns}
        getRowId={(r) => r.leaseId}
        loading={loading}
        skeletonRows={5}
        selection={canRemind ? selection : undefined}
        onSelectionChange={canRemind ? setSelection : undefined}
        onRowClick={(r) => onOpen ? onOpen(r) : 
          router.push(
            `/real-estate/properties/${r.property.slug}?unit=${encodeURIComponent(r.unit.label)}`,
            { scroll: false },
          )
        }
        rowTone={(r) => (r.daysLate > 30 ? "danger" : undefined)}
        caption="Tenants with overdue rent"
        empty={
          <EmptyState
            icon={<CheckIcon />}
            title="No overdue rent"
            description="Every tenant is up to date."
          />
        }
        mobileCard={(r) => (
          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <PersonCell
                name={r.tenant.name}
                meta={`${r.property.name} · ${r.unit.label}`}
              />
              <DaysOverdueChip days={r.daysLate} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold tabular-nums">
                {formatRWF(r.balance, true)}
              </span>
              {canRecord ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => (e.stopPropagation(), onRecordPayment(r))}
                >
                  Record payment
                </Button>
              ) : null}
            </div>
          </div>
        )}
      />
      {limit && shown.length > limit && viewAllHref ? (
        <Link
          href={viewAllHref}
          className="self-end text-[13px] font-medium text-brand-ink hover:underline"
        >
          View all {shown.length} overdue tenants
        </Link>
      ) : null}
      {remind ? (
        <SendRemindersModal
          open
          onOpenChange={(o) => !o && setRemind(null)}
          recipients={recipients}
          onSend={async (ids, channel, message) => {
            await realEstateApi.sendRentReminders(ids, channel, message);
            setSelection({});
          }}
        />
      ) : null}
    </div>
  );
}
