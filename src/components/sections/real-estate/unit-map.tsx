"use client";

import {
  ChevronRightIcon,
  ClockIcon,
  InfoIcon,
  LayoutGridIcon,
  ListIcon,
  WrenchIcon,
} from "lucide-react";
import { useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { UnitRow } from "@/data/selectors";
import { UNIT_TYPE_LABEL } from "@/data/selectors";
import { formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { UNIT_STATUS, UnitStatusChip } from "./status";

export type UnitMapView = "map" | "list";

const floorName = (f: number, houses: boolean) =>
  houses ? "Houses" : f === 0 ? "Ground floor" : `Floor ${f}`;
/** "Claudine Uwase" → "C. Uwase" (long names stay readable on a 96 px tile). */
const shortName = (n: string) => {
  const parts = n.split(" ");
  return parts.length > 1 && n.length > 12
    ? `${parts[0]![0]}. ${parts.slice(1).join(" ")}`
    : n;
};

function describe(r: UnitRow) {
  const bits = [r.unit.label, r.tenant?.name ?? UNIT_STATUS[r.status].label];
  if (r.overdue)
    bits.push(`overdue ${r.daysLate} days, ${formatRWF(r.overdue, true)}`);
  if (r.status === "reserved" && r.lease)
    bits.push(`moves in ${r.lease.start}`);
  if (r.ticket) bits.push(`open ticket: ${r.ticket.title}`);
  return bits.join(", ");
}

function group(rows: UnitRow[]) {
  const floors = new Map<number, UnitRow[]>();
  for (const r of rows)
    floors.set(r.unit.floor, [...(floors.get(r.unit.floor) ?? []), r]);
  return [...floors.entries()].sort((a, b) => b[0] - a[0]);
}

/** Legend: tenancy states (add up to the unit count) and the overlay flags, counted separately. */
export function UnitMapLegend({ rows }: { rows: UnitRow[] }) {
  const count = (s: UnitRow["status"]) =>
    rows.filter((r) => r.status === s).length;
  const overdue = rows.filter((r) => r.overdue > 0).length;
  const tickets = rows.filter((r) => r.ticket).length;
  return (
    <ul
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-3"
      aria-label="Legend"
    >
      {(["occupied", "vacant", "reserved", "maintenance"] as const).map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-full"
            style={{ background: UNIT_STATUS[s].color }}
            aria-hidden
          />
          {UNIT_STATUS[s].label}{" "}
          <span className="font-semibold text-ink tabular-nums">
            {count(s)}
          </span>
        </li>
      ))}
      <li className="flex items-center gap-1.5 border-l border-line pl-4 text-danger">
        <ClockIcon className="size-3.5" /> Overdue{" "}
        <span className="font-semibold tabular-nums">{overdue}</span>
      </li>
      <li className="flex items-center gap-1.5 text-warning">
        <WrenchIcon className="size-3.5" /> Open ticket{" "}
        <span className="font-semibold tabular-nums">{tickets}</span>
      </li>
    </ul>
  );
}

function Tile({
  r,
  onClick,
  selected,
}: {
  r: UnitRow;
  onClick: () => void;
  selected?: boolean;
}) {
  const s = UNIT_STATUS[r.status];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={describe(r)}
          aria-pressed={selected}
          className={cn(
            "relative flex h-[68px] w-full flex-col items-center justify-center gap-0.5 rounded-[10px] border px-1.5 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-ring",
            r.status === "occupied" &&
              "border-line bg-surface hover:border-line-strong hover:bg-subtle",
            r.status === "vacant" &&
              "border-success/30 bg-success-tint hover:border-success/60",
            r.status === "reserved" &&
              "border-info/30 bg-info-tint hover:border-info/60",
            r.status === "maintenance" &&
              "border-warning-fill/40 bg-warning-soft hover:border-warning-fill",
            r.overdue > 0 &&
              "border-danger/40 bg-danger-tint hover:border-danger/70",
            selected && "ring-2 ring-brand",
          )}
        >
          <span className="text-[13px] font-semibold">{r.unit.label}</span>
          <span
            className={cn(
              "w-full truncate text-[11px]",
              r.tenant ? "text-ink-3" : "font-medium",
            )}
            style={r.tenant ? undefined : { color: s.color }}
          >
            {r.status === "occupied" || (r.status === "reserved" && r.tenant)
              ? shortName(r.tenant?.name ?? "")
              : s.label}
          </span>
          {r.overdue > 0 ? (
            <span className="flex items-center gap-0.5 text-[11px] font-semibold text-danger tabular-nums">
              <ClockIcon className="size-3" /> {r.daysLate}d
            </span>
          ) : r.ticket || r.status === "maintenance" ? (
            <WrenchIcon className="size-3.5 text-warning" aria-hidden />
          ) : null}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">
        <div className="font-semibold">
          {r.unit.label}
          {r.tenant ? ` · ${r.tenant.name}` : ` · ${s.label}`}
        </div>
        <div className="opacity-80">
          {UNIT_TYPE_LABEL[r.unit.type]} · {r.unit.sizeSqm} m² ·{" "}
          {formatRWF(r.lease?.rent ?? r.unit.rent, true)}/month
        </div>
        {r.overdue ? (
          <div>
            Balance {formatRWF(r.overdue, true)} · {r.daysLate} days overdue
          </div>
        ) : null}
        {r.ticket ? <div>Ticket: {r.ticket.title}</div> : null}
        <div className="mt-1 opacity-70">
          {r.status === "vacant" ? "Click to assign a tenant" : "Click to open"}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Units by floor as a tile map (status by tint + icon + word) or as a list grouped by floor.
 * Every tile is a button with a full aria-label. Used by S11 overview/units, S12 unit pick, S13.
 */
export function UnitMap({
  rows,
  view,
  onViewChange,
  onUnitClick,
  selectedLabel,
  loading,
  houses,
}: {
  rows: UnitRow[] | undefined;
  view: UnitMapView;
  onViewChange?: (v: UnitMapView) => void;
  onUnitClick: (row: UnitRow) => void;
  selectedLabel?: string;
  loading?: boolean;
  /** Houses have no floors: one group. */
  houses?: boolean;
}) {
  const floors = useMemo(() => group(rows ?? []), [rows]);
  if (loading || !rows)
    return (
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading units"
      >
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="grid grid-cols-[72px_repeat(auto-fill,minmax(88px,1fr))] gap-2"
          >
            {Array.from({ length: 6 }, (_, k) => (
              <Skeleton key={k} className="h-[68px]" />
            ))}
          </div>
        ))}
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <UnitMapLegend rows={rows} />
        {onViewChange ? (
          <SegmentedControl
            aria-label="Unit view"
            size="sm"
            value={view}
            onChange={onViewChange}
            segments={[
              {
                value: "map",
                label: (
                  <span className="flex items-center gap-1.5">
                    <LayoutGridIcon className="size-3.5" />
                    Map
                  </span>
                ),
              },
              {
                value: "list",
                label: (
                  <span className="flex items-center gap-1.5">
                    <ListIcon className="size-3.5" />
                    List
                  </span>
                ),
              },
            ]}
          />
        ) : null}
      </div>
      {view === "map" ? (
        <div className="flex flex-col gap-2">
          {floors.map(([floor, units]) => (
            <section
              key={floor}
              aria-label={floorName(floor, Boolean(houses))}
              className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-2 md:grid-cols-[84px_minmax(0,1fr)]"
            >
              <div className="pt-3">
                <div className="text-[13px] font-semibold">
                  {floorName(floor, Boolean(houses))}
                </div>
                <div className="text-[11px] text-ink-4">
                  {units.length} units
                </div>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
                {units.map((r) => (
                  <Tile
                    key={r.unit.id}
                    r={r}
                    selected={r.unit.label === selectedLabel}
                    onClick={() => onUnitClick(r)}
                  />
                ))}
              </div>
            </section>
          ))}
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-4">
            <InfoIcon className="size-3.5" /> Select a unit to see its lease,
            tenant and payments.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {floors.map(([floor, units]) => (
            <section key={floor} aria-label={floorName(floor, Boolean(houses))}>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-ink-4 uppercase">
                {floorName(floor, Boolean(houses))}
              </h3>
              <ul className="divide-y divide-divider rounded-[12px] border border-line">
                {units.map((r) => (
                  <li key={r.unit.id}>
                    <button
                      type="button"
                      onClick={() => onUnitClick(r)}
                      aria-label={describe(r)}
                      className={cn(
                        "flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none",
                        r.unit.label === selectedLabel && "bg-brand-tint",
                      )}
                    >
                      <span className="w-14 shrink-0 font-semibold">
                        {r.unit.label}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">
                          {r.tenant?.name ?? UNIT_TYPE_LABEL[r.unit.type]}
                        </span>
                        <span className="block truncate text-xs text-ink-4">
                          {UNIT_TYPE_LABEL[r.unit.type]} ·{" "}
                          {formatRWF(r.lease?.rent ?? r.unit.rent)} RWF
                        </span>
                      </span>
                      {r.overdue ? (
                        <span className="text-right text-xs font-semibold text-danger tabular-nums">
                          {formatRWF(r.overdue)}
                          <span className="block font-normal">
                            {r.daysLate} days late
                          </span>
                        </span>
                      ) : null}
                      {r.ticket ? (
                        <WrenchIcon
                          className="size-3.5 text-warning"
                          aria-hidden
                        />
                      ) : null}
                      <UnitStatusChip status={r.status} />
                      <ChevronRightIcon
                        className="size-4 text-ink-5"
                        aria-hidden
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
