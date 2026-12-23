"use client";

import { downloadDocument } from "@/components/sections/shared/files";
import { createColumnHelper } from "@tanstack/react-table";
import {
  ActivityIcon,
  AlarmClockIcon,
  BellIcon,
  CircleAlertIcon,
  FileTextIcon,
  LayoutGridIcon,
  PlusIcon,
  ReceiptIcon,
  WalletIcon,
  WrenchIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCan } from "@/components/auth/session";
import { ListCard, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal } from "@/components/blocks/overlays";
import { EmptyState } from "@/components/blocks/states";
import { ActivityTimeline } from "@/components/blocks/timeline";
import { SendRemindersModal } from "@/components/sections/shared/payments";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { RelativeTime } from "@/components/ui/date-text";
import { MoneyField } from "@/components/ui/money-field";
import { MonoRef } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { FileRow, PersonCell } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { realEstateApi } from "@/data/api";
import { daysBetween, now, today } from "@/data/clock";
import { monthName, UNIT_TYPE_LABEL, type UnitRow } from "@/data/selectors";
import type { Unit } from "@/domain/real-estate";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatPercent, formatRWF } from "@/lib/format";
import { useQueryState, parseAsBoolean } from "@/lib/url-state";
import { ArrearsTable } from "./arrears-table";
import { MaintenanceSummary, PRIORITY_TONE } from "./maintenance-summary";
import { useProperty } from "./property-detail";
import { LeaseProgressCell, LeaseStatusBadge, UnitStatusChip } from "./status";
import { UnitMap, type UnitMapView } from "./unit-map";
import { UnitsEditor, type UnitDraft } from "./units-editor";

const VIEW_KEY = "pec:unit-map-view";
/** Map/List choice persisted on this device; phones start on the list. */
function useUnitView(): [UnitMapView, (v: UnitMapView) => void] {
  const [v, setV] = useState<UnitMapView>("map");
  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY) as UnitMapView | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the device preference after hydration
    setV(saved ?? (window.innerWidth < 768 ? "list" : "map"));
  }, []);
  return [v, (x) => (localStorage.setItem(VIEW_KEY, x), setV(x))];
}

/** "This month" money card for a property (S11, S15). */
export function PeriodMoneySummary({
  month,
  landlordSlug,
}: {
  month: ReturnType<typeof useProperty>["data"]["stats"]["month"];
  landlordSlug?: string;
}) {
  const rate = month.due ? month.collected / month.due : 0;
  const line = (label: string, v: number, cls?: string) => (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-ink-3">{label}</span>
      <span className={`font-semibold tabular-nums ${cls ?? ""}`}>
        {formatRWF(v, true)}
      </span>
    </div>
  );
  return (
    <div className="flex flex-col gap-2.5">
      {line("Rent due", month.due)}
      {line("Collected", month.collected, "text-success")}
      {line(
        "Outstanding",
        month.outstanding,
        month.outstanding ? "text-danger" : undefined,
      )}
      <ProgressBar
        label="Collected vs outstanding"
        segments={[
          { value: rate, tone: "brand", label: "Collected" },
          { value: 1 - rate, tone: "danger", label: "Outstanding" },
        ]}
      />
      <div className="mt-1 border-t border-divider pt-2.5">
        {line("Maintenance spent", month.expenses)}
      </div>
      {line(
        `Commission (${formatPercent(month.bps / 10_000, month.bps % 100 ? 1 : 0)})`,
        month.commission,
      )}
      <div className="flex justify-between gap-3 border-t border-divider pt-2.5 text-sm font-semibold">
        <span>Landlord payout due</span>
        <span className="tabular-nums">{formatRWF(month.payout, true)}</span>
      </div>
      {landlordSlug ? (
        <Button variant="outline" asChild className="mt-1">
          <Link
            href={`/real-estate/landlords/${landlordSlug}/statement?period=${month.period}`}
          >
            Prepare payout
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

/** S11 Overview tab: unit map (8) | this month, needs attention, recent activity (4). */
export function PropertyOverviewTab() {
  const { data: d, openUnit } = useProperty();
  const [view, setView] = useUnitView();
  const [remind, setRemind] = useState(false);
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const ending = d.rows.filter(
    (r) =>
      r.status === "occupied" &&
      r.lease &&
      daysBetween(today(), r.lease.end) <= 30,
  );
  const urgent = d.tickets.filter(
    (t) => t.status !== "done" && t.status !== "cancelled",
  );
  const overdue = d.arrears;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Panel
        title="Unit map"
        icon={<LayoutGridIcon />}
        action={
          <Link
            href={`/real-estate/properties/${d.property.slug}/units`}
            className="text-[13px] font-medium text-brand-ink hover:underline"
          >
            All units
          </Link>
        }
      >
        {d.rows.length ? (
          <UnitMap
            rows={d.rows}
            view={view}
            onViewChange={setView}
            onUnitClick={(r) => openUnit(r.unit.label)}
            houses={d.property.type === "houses"}
          />
        ) : (
          <EmptyState
            title="No units yet"
            description="Add floors and units to start leasing this property."
            action={
              canEdit ? (
                <Button asChild>
                  <Link
                    href={`/real-estate/properties/${d.property.slug}/units?add=1`}
                  >
                    Add units
                  </Link>
                </Button>
              ) : undefined
            }
          />
        )}
      </Panel>
      <div className="flex flex-col gap-6">
        <Panel
          title={`This month · ${monthName(d.stats.month.period)}`}
          icon={<WalletIcon />}
        >
          <PeriodMoneySummary
            month={d.stats.month}
            landlordSlug={d.landlord?.slug}
          />
        </Panel>
        <ListCard title="Needs attention" icon={<CircleAlertIcon />}>
          {overdue.length || urgent.length || ending.length ? (
            <ul className="flex flex-col divide-y divide-divider">
              {overdue.length ? (
                <li className="flex items-start gap-3 py-2.5 text-sm">
                  <CircleAlertIcon className="mt-0.5 size-4 text-danger" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {overdue.length} tenant{overdue.length === 1 ? "" : "s"}{" "}
                      overdue ·{" "}
                      {formatRWF(
                        overdue.reduce((s, r) => s + r.balance, 0),
                        true,
                      )}
                    </span>
                    <span className="block truncate text-xs text-ink-4">
                      {overdue
                        .slice(0, 3)
                        .map(
                          (r) =>
                            `${r.unit.label} ${r.tenant.name.split(" ")[0]}`,
                        )
                        .join(" · ")}
                    </span>
                  </span>
                  {canEdit ? (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => setRemind(true)}
                    >
                      <BellIcon /> Remind
                    </Button>
                  ) : null}
                </li>
              ) : null}
              {urgent.slice(0, 2).map((t) => (
                <li
                  key={t.id}
                  className="flex items-start gap-3 py-2.5 text-sm"
                >
                  <WrenchIcon className="mt-0.5 size-4 text-warning" />
                  <Link
                    href={`/real-estate/maintenance/${t.ref}`}
                    className="min-w-0 flex-1 hover:underline"
                  >
                    <span className="block truncate font-medium">
                      {t.title}
                      {t.unitId
                        ? ` · ${d.rows.find((r) => r.unit.id === t.unitId)?.unit.label}`
                        : ""}
                    </span>
                    <span className="block text-xs text-ink-4">
                      Reported <RelativeTime now={now()} value={t.reportedAt} /> ·{" "}
                      {t.assigneeId
                        ? `assigned to ${t.assigneeName}`
                        : "not assigned"}
                    </span>
                  </Link>
                  <Chip tone={PRIORITY_TONE[t.priority]} className="capitalize">
                    {t.priority}
                  </Chip>
                </li>
              ))}
              {ending.length ? (
                <li className="flex items-start gap-3 py-2.5 text-sm">
                  <AlarmClockIcon className="mt-0.5 size-4 text-warning" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {ending.length} lease{ending.length === 1 ? "" : "s"} end
                      within 30 days
                    </span>
                    <span className="block truncate text-xs text-ink-4">
                      {ending
                        .map(
                          (r) => `${r.unit.label} ${formatDate(r.lease!.end)}`,
                        )
                        .join(" · ")}
                    </span>
                  </span>
                  <Link
                    href={`/real-estate/leases/${ending[0]!.lease!.ref}`}
                    className="text-xs font-medium text-brand-ink hover:underline"
                  >
                    Renew
                  </Link>
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="flex items-center gap-2 py-3 text-sm text-success">
              <span className="size-2 rounded-full bg-success" /> All clear —
              nothing needs your attention.
            </p>
          )}
        </ListCard>
        <ListCard title="Recent activity" icon={<ActivityIcon />}>
          {d.activity.length ? (
            <ActivityTimeline
              items={d.activity
                .slice(0, 5)
                .map((e) => ({
                  id: e.id,
                  actor: e.actor,
                  action: e.summary,
                  time: <RelativeTime now={now()} value={e.at} />,
                }))}
            />
          ) : (
            <p className="py-3 text-sm text-ink-4">No activity yet.</p>
          )}
        </ListCard>
      </div>
      {remind ? (
        <SendRemindersModal
          open
          onOpenChange={setRemind}
          recipients={overdue.map((r) => ({
            id: r.leaseId,
            name: r.tenant.name,
            phone: r.tenant.contact.phone,
            email: r.tenant.contact.email,
            amount: r.balance,
            daysLate: r.daysLate,
          }))}
          onSend={(ids, ch, msg) =>
            realEstateApi.sendRentReminders(ids, ch, msg)
          }
        />
      ) : null}
    </div>
  );
}

const ucol = createColumnHelper<typeof dataTableFeatures, UnitRow>();

/** S11 Units tab: map/list, an editable table (rent, availability) and "Add units". */
export function PropertyUnitsTab() {
  const { data: d, openUnit } = useProperty();
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const [view, setView] = useUnitView();
  const [adding, setAdding] = useQueryState("add", {
    ...parseAsBoolean,
    default: false,
  });
  const [drafts, setDrafts] = useState<UnitDraft[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<UnitRow | null>(null);

  const save = async () => {
    const err = realEstateApi.unitErrors(
      drafts,
      d.rows.map((r) => r.unit.label),
    );
    if (err) return setError(err);
    setBusy(true);
    try {
      await realEstateApi.addUnits(d.property.id, drafts);
      notify.success(
        `${drafts.length} unit${drafts.length === 1 ? "" : "s"} added to ${d.property.name}.`,
      );
      setDrafts([]);
      setError(undefined);
      setAdding(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (u: Unit) => {
    try {
      const removed = await realEstateApi.removeUnit(u.id);
      toastUndo(`Unit ${u.label} deleted.`, () =>
        realEstateApi.restoreUnit(removed),
      );
    } catch (e) {
      notify.error(`Couldn't delete ${u.label}.`, {
        description: errorText(e),
      });
    }
  };

  const columns = ucol.columns([
    ucol.accessor((r) => r.unit.label, {
      id: "unit",
      header: "Unit",
      cell: (c) => <span className="font-semibold">{c.getValue()}</span>,
    }),
    ucol.accessor((r) => UNIT_TYPE_LABEL[r.unit.type], {
      id: "type",
      header: "Type",
      meta: { hideBelow: "md" },
    }),
    ucol.accessor((r) => r.unit.floor, {
      id: "floor",
      header: "Floor",
      meta: { numeric: true, hideBelow: "lg" },
    }),
    ucol.accessor((r) => r.unit.sizeSqm, {
      id: "size",
      header: "m²",
      meta: { numeric: true, hideBelow: "lg" },
    }),
    ucol.accessor((r) => r.status, {
      id: "status",
      header: "Status",
      cell: (c) => <UnitStatusChip status={c.getValue()} />,
    }),
    ucol.accessor((r) => r.tenant?.name ?? "", {
      id: "tenant",
      header: "Tenant",
      cell: (c) => c.getValue() || <span className="text-ink-4">–</span>,
      meta: { hideBelow: "md" },
    }),
    ucol.accessor((r) => r.lease?.rent ?? r.unit.rent, {
      id: "rent",
      header: "Rent",
      cell: (c) => formatRWF(c.getValue()),
      meta: {
        numeric: true,
        footer: formatRWF(
          d.rows.reduce((s, r) => s + (r.lease?.rent ?? r.unit.rent), 0),
        ),
      },
    }),
    ucol.accessor((r) => r.overdue, {
      id: "overdue",
      header: "Overdue",
      cell: (c) =>
        c.getValue() ? (
          <span className="font-medium text-danger tabular-nums">
            {formatRWF(c.getValue())}
          </span>
        ) : (
          "–"
        ),
      meta: { numeric: true },
    }),
    ...(canEdit
      ? [
          ucol.display({
            id: "edit",
            header: () => <span className="sr-only">Edit</span>,
            cell: (c) => (
              <span
                className="flex justify-end gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setEditing(c.row.original)}
                >
                  Edit
                </Button>
                {!c.row.original.lease ? (
                  <Button
                    size="xs"
                    variant="ghost"
                    className="text-danger"
                    onClick={() => void remove(c.row.original.unit)}
                  >
                    Delete
                  </Button>
                ) : null}
              </span>
            ),
          }),
        ]
      : []),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title="Units"
        icon={<LayoutGridIcon />}
        action={
          canEdit ? (
            <Button size="sm" onClick={() => setAdding(true)}>
              <PlusIcon /> Add units
            </Button>
          ) : undefined
        }
      >
        {d.rows.length ? (
          <UnitMap
            rows={d.rows}
            view={view}
            onViewChange={setView}
            onUnitClick={(r) => openUnit(r.unit.label)}
            houses={d.property.type === "houses"}
          />
        ) : (
          <EmptyState
            title="No units yet"
            description="Add floors and units to start leasing this property."
          />
        )}
      </Panel>
      {d.rows.length ? (
        <DataTable
          data={d.rows}
          columns={columns}
          getRowId={(r) => r.unit.id}
          onRowClick={(r) => openUnit(r.unit.label)}
          showFooter
          caption="Units"
          rowTone={(r) => (r.overdue ? "danger" : undefined)}
          mobileCard={(r) => (
            <div className="flex items-center justify-between gap-3">
              <PersonCell
                name={r.unit.label}
                meta={r.tenant?.name ?? UNIT_TYPE_LABEL[r.unit.type]}
              />
              <UnitStatusChip status={r.status} />
            </div>
          )}
        />
      ) : null}
      <Modal
        open={adding}
        onOpenChange={(o) => setAdding(o ? true : null)}
        size="lg"
        title={`Add units to ${d.property.name}`}
        description="Generate a block or add rows one by one. New units start as available."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(null)}>
              Cancel
            </Button>
            <Button loading={busy} disabled={!drafts.length} onClick={save}>
              Add {drafts.length || ""} unit{drafts.length === 1 ? "" : "s"}
            </Button>
          </>
        }
      >
        <UnitsEditor
          value={drafts}
          onChange={setDrafts}
          propertyType={d.property.type}
          error={error}
        />
      </Modal>
      {editing ? (
        <EditUnitModal row={editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function EditUnitModal({
  row,
  onClose,
}: {
  row: UnitRow;
  onClose: () => void;
}) {
  const [rent, setRent] = useState<number | null>(row.unit.rent);
  const [hold, setHold] = useState<string>(row.unit.hold ?? "available");
  const [busy, setBusy] = useState(false);
  const occupied = row.status === "occupied";
  const save = async () => {
    setBusy(true);
    try {
      await realEstateApi.updateUnit(row.unit.id, {
        rent: rent ?? 0,
        hold: hold === "available" ? null : (hold as Unit["hold"]),
      });
      notify.success(`Unit ${row.unit.label} updated.`);
      onClose();
    } catch (e) {
      notify.error(`Couldn't update ${row.unit.label}.`, {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit unit ${row.unit.label}`}
      description={
        occupied
          ? "The new listed rent applies to the next lease. The current lease keeps its rent."
          : undefined
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!rent} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Listed rent per month
          <MoneyField
            value={rent}
            onChange={setRent}
            aria-label="Listed rent"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Availability
          <Select value={hold} onValueChange={setHold} disabled={occupied}>
            <SelectTrigger className="w-full" aria-label="Availability">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="available">Available to let</SelectItem>
              <SelectItem value="reserved">Reserved (hold)</SelectItem>
              <SelectItem value="maintenance">Under maintenance</SelectItem>
            </SelectContent>
          </Select>
          {occupied ? (
            <span className="text-xs font-normal text-ink-4">
              End the lease before putting the unit on hold.
            </span>
          ) : null}
        </label>
      </div>
    </Modal>
  );
}

type LeaseRow = ReturnType<typeof useProperty>["data"]["leases"][number] & {
  balance: number;
};
const lcol = createColumnHelper<typeof dataTableFeatures, LeaseRow>();

/** S11 Leases tab: every lease on the property with status and progress. */
export function PropertyLeasesTab() {
  const { data: d, newLease } = useProperty();
  const router = useRouter();
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const balances = new Map(d.rows.map((r) => [r.lease?.id, r.overdue]));
  const rows: LeaseRow[] = d.leases
    .map((l) => ({ ...l, balance: balances.get(l.lease.id) ?? 0 }))
    .sort((a, b) => b.lease.start.localeCompare(a.lease.start));
  const columns = lcol.columns([
    lcol.accessor((r) => r.tenant.name, {
      id: "tenant",
      header: "Tenant",
      cell: (c) => (
        <PersonCell
          name={c.getValue()}
          meta={<MonoRef value={c.row.original.lease.ref} />}
        />
      ),
    }),
    lcol.accessor((r) => r.unit.label, { id: "unit", header: "Unit" }),
    lcol.accessor((r) => r.lease.end, {
      id: "status",
      header: "Status",
      cell: (c) => <LeaseStatusBadge lease={c.row.original.lease} />,
    }),
    lcol.accessor((r) => r.lease.start, {
      id: "progress",
      header: "Term",
      cell: (c) => <LeaseProgressCell lease={c.row.original.lease} />,
      meta: { hideBelow: "lg" },
    }),
    lcol.accessor((r) => r.lease.rent, {
      id: "rent",
      header: "Rent",
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true },
    }),
    lcol.accessor("balance", {
      header: "Overdue",
      cell: (c) =>
        c.getValue() ? (
          <span className="font-medium text-danger tabular-nums">
            {formatRWF(c.getValue())}
          </span>
        ) : (
          "–"
        ),
      meta: { numeric: true },
    }),
  ]);
  return (
    <Panel
      title="Leases"
      icon={<FileTextIcon />}
      action={
        canCreate && d.stats.occupancy.vacant ? (
          <Button size="sm" onClick={() => newLease()}>
            <PlusIcon /> New lease
          </Button>
        ) : undefined
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(r) => r.lease.id}
        onRowClick={(r) => router.push(`/real-estate/leases/${r.lease.ref}`)}
        caption="Leases"
        empty={
          <EmptyState
            title="No leases yet"
            description="Assign a tenant to a vacant unit to create the first lease."
          />
        }
        mobileCard={(r) => (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <PersonCell
                name={r.tenant.name}
                meta={`${r.unit.label} · ${formatRWF(r.lease.rent)} RWF`}
              />
              <LeaseStatusBadge lease={r.lease} />
            </div>
            <LeaseProgressCell lease={r.lease} />
          </div>
        )}
      />
    </Panel>
  );
}

/** S11 Money tab: last 6 months, overdue rent and payments received. */
export function PropertyMoneyTab() {
  const { data: d, openUnit } = useProperty();
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel title="Last 6 months" icon={<WalletIcon />}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">
                Rent due, collected and payout by month
              </caption>
              <thead className="text-xs text-ink-4">
                <tr className="border-b border-line">
                  <th className="py-2 text-left font-medium">Month</th>
                  <th className="py-2 text-right font-medium">Due</th>
                  <th className="py-2 text-right font-medium">Collected</th>
                  <th className="py-2 text-right font-medium max-sm:hidden">
                    Commission
                  </th>
                  <th className="py-2 text-right font-medium max-sm:hidden">
                    Expenses
                  </th>
                  <th className="py-2 text-right font-medium">Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider tabular-nums">
                {[...d.months].reverse().map((m) => (
                  <tr key={m.period}>
                    <td className="py-2">{monthName(m.period)}</td>
                    <td className="py-2 text-right">{formatRWF(m.due)}</td>
                    <td className="py-2 text-right">
                      {formatRWF(m.collected)}{" "}
                      <span className="text-xs text-ink-4">
                        {m.due ? formatPercent(m.collected / m.due) : ""}
                      </span>
                    </td>
                    <td className="py-2 text-right max-sm:hidden">
                      {formatRWF(m.commission)}
                    </td>
                    <td className="py-2 text-right max-sm:hidden">
                      {formatRWF(m.expenses)}
                    </td>
                    <td className="py-2 text-right font-medium">
                      {formatRWF(m.payout)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel
          title={`This month · ${monthName(d.stats.month.period)}`}
          icon={<WalletIcon />}
        >
          <PeriodMoneySummary
            month={d.stats.month}
            landlordSlug={d.landlord?.slug}
          />
        </Panel>
      </div>
      <Panel title="Overdue rent" icon={<CircleAlertIcon />}>
        <ArrearsTable
          rows={d.arrears}
          showPropertyFilter={false}
          onOpen={(r) => openUnit(r.unit.label)}
          onRecordPayment={(r) => openUnit(r.unit.label, true)}
        />
      </Panel>
      <ListCard
        title="Payments received"
        icon={<ReceiptIcon />}
        count={d.receipts.length}
        viewAllHref={`/real-estate/rent?property=${d.property.slug}`}
      >
        {d.receipts.length ? (
          <ul className="divide-y divide-divider">
            {d.receipts.slice(0, 8).map((r) => (
              <li key={r.ref}>
                <Link
                  href={`/real-estate/rent/payments/${r.ref}`}
                  className="flex items-center gap-3 py-2.5 text-sm hover:bg-subtle"
                >
                  <MonoRef value={r.ref} />
                  <span className="min-w-0 flex-1 truncate">
                    {r.tenant.name} · {r.unit.label}
                  </span>
                  <span className="text-xs text-ink-4 max-sm:hidden">
                    {formatDate(r.paidAt, "medium")}
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatRWF(r.amount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-sm text-ink-4">No payments yet.</p>
        )}
      </ListCard>
    </div>
  );
}

/** S11 Maintenance tab: status tiles and every ticket on this property. */
export function PropertyMaintenanceTab() {
  const { data: d } = useProperty();
  const period = today().slice(0, 7);
  const t = d.tickets;
  const open = t.filter(
    (x) =>
      x.status === "open" ||
      x.status === "assigned" ||
      x.status === "in-progress",
  );
  return (
    <div className="flex flex-col gap-6">
      <Panel title="Maintenance" icon={<WrenchIcon />}>
        <MaintenanceSummary
          limit={50}
          boardHref={`/real-estate/maintenance?property=${d.property.slug}`}
          counts={{
            open: t.filter((x) => x.status === "open").length,
            assigned: t.filter((x) => x.status === "assigned").length,
            inProgress: t.filter((x) => x.status === "in-progress").length,
            done: t.filter(
              (x) =>
                x.status === "done" && x.resolvedAt?.slice(0, 7) === period,
            ).length,
          }}
          rows={open.map((x) => ({
            ticket: x,
            place: [
              d.rows.find((r) => r.unit.id === x.unitId)?.unit.label,
              `reported ${formatDate(x.reportedAt)}`,
            ]
              .filter(Boolean)
              .join(" · "),
            assignee: x.assigneeName,
          }))}
        />
      </Panel>
      <ListCard
        title="Resolved"
        icon={<WrenchIcon />}
        count={t.filter((x) => x.status === "done").length}
      >
        <ul className="divide-y divide-divider">
          {t
            .filter((x) => x.status === "done")
            .slice(0, 10)
            .map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{x.title}</span>
                <span className="text-xs text-ink-4">
                  {x.resolvedAt ? formatDate(x.resolvedAt, "medium") : ""}
                </span>
                <span className="font-medium tabular-nums">
                  {x.cost ? formatRWF(x.cost) : "–"}
                </span>
              </li>
            ))}
        </ul>
      </ListCard>
    </div>
  );
}

/** S11 Documents tab: lease contracts and files linked to the property. */
export function PropertyDocumentsTab() {
  const { data: d } = useProperty();
  return (
    <ListCard
      title="Documents"
      icon={<FileTextIcon />}
      count={d.documents.length}
      viewAllHref="/documents"
    >
      {d.documents.length ? (
        <ul className="divide-y divide-divider">
          {d.documents.map((doc) => (
            <li key={doc.id} className="py-1">
              <FileRow
                name={doc.name}
                size={doc.sizeBytes}
                meta={`${doc.version ? `v${doc.version} · ` : ""}${formatDate(doc.uploadedAt, "medium")}${doc.locked ? " · signed" : ""}`}
                onDownload={async () => {
                  const url = await realEstateApi.getDocumentUrl(doc.id);
                  if (url) window.open(url, "_blank", "noopener");
                  else downloadDocument(doc);
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="No documents yet"
          description="Signed leases and property papers will show here."
        />
      )}
    </ListCard>
  );
}
