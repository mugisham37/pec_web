"use client";

import {
  AlarmClockIcon,
  CircleAlertIcon,
  CheckCircle2Icon,
  MapPinIcon,
  WrenchIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActionMenu, type ActionItem } from "@/components/ui/action-menu";
import { Chip } from "@/components/ui/chip";
import { PersonAvatar } from "@/components/ui/identity";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import { PROPERTY_TYPE_LABEL, type propertyStats } from "@/data/selectors";
import { imageFor } from "@/data/media";
import type { Landlord, Property } from "@/domain/real-estate";
import { formatCompactRWF, formatPercent } from "@/lib/format";
import { toneText } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { occupancyTone } from "./status";

export type PropertyStats = ReturnType<typeof propertyStats>;

/** The one signal worth showing on a card, most urgent first (or nothing). */
function signal(
  p: Property,
  s: PropertyStats,
):
  | {
      tone: "danger" | "warning" | "success";
      icon: ReactNode;
      text: string;
      href: string;
    }
  | undefined {
  const base = `/real-estate/properties/${p.slug}`;
  if (s.overdueTenants)
    return {
      tone: "danger",
      icon: <CircleAlertIcon />,
      text: `${s.overdueTenants} tenant${s.overdueTenants === 1 ? "" : "s"} overdue`,
      href: `${base}/money`,
    };
  if (s.openTickets)
    return {
      tone: "warning",
      icon: <WrenchIcon />,
      text: `${s.openTickets} open ticket${s.openTickets === 1 ? "" : "s"}`,
      href: `${base}/maintenance`,
    };
  if (s.endingSoon)
    return {
      tone: "warning",
      icon: <AlarmClockIcon />,
      text: `${s.endingSoon} lease${s.endingSoon === 1 ? "" : "s"} ending soon`,
      href: `${base}/leases`,
    };
  if (s.occupancy.total && s.occupancy.vacant === 0)
    return {
      tone: "success",
      icon: <CheckCircle2Icon />,
      text: "Fully let · all rent current",
      href: base,
    };
  return undefined;
}

/**
 * Property tile: photo with vacancy + type, name (the one link), location, occupancy, rent,
 * collected and landlord, plus the most urgent signal. `preview` is the wizard's live draft.
 * Used by S09, S10 preview, S15 landlord properties, S18.
 */
export function PropertyCard({
  property,
  landlord,
  stats,
  actions,
  preview,
  photo,
}: {
  property: Pick<
    Property,
    "id" | "slug" | "name" | "type" | "neighbourhood" | "district" | "status"
  >;
  landlord?: Pick<Landlord, "name">;
  stats?: PropertyStats;
  actions?: ActionItem[];
  /** Wizard preview: no link, "Draft" badge, units counted from the form. */
  preview?: { units: number; rent: number };
  photo?: string;
}) {
  const occ = stats?.occupancy;
  const sig =
    stats && !preview ? signal(property as Property, stats) : undefined;
  const rate = occ?.total ? occ.rate : 0;
  const vacancy = preview
    ? "Draft"
    : !occ?.total
      ? "No units yet"
      : property.status === "archived"
        ? "Archived"
        : occ.vacant
          ? `${occ.vacant} vacant`
          : "Fully let";
  const name = property.name || "Untitled property";
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-xs transition-shadow focus-within:ring-2 focus-within:ring-brand-ring hover:shadow-raised">
      <div className="relative">
        <StockImage
          src={photo ?? imageFor("properties", property.id)}
          alt={`${name} exterior`}
          ratio="16/9"
        />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <Chip
              tone={preview ? "neutral" : occ?.vacant ? "success" : "neutral"}
              className="bg-surface/95 shadow-xs backdrop-blur"
            >
              {vacancy}
            </Chip>
            <Chip
              tone="outline"
              className="bg-surface/95 shadow-xs backdrop-blur"
            >
              {PROPERTY_TYPE_LABEL[property.type]}
            </Chip>
          </div>
          {actions?.length ? (
            <div className="relative z-10 rounded-control bg-surface shadow-xs">
              <ActionMenu items={actions} label={`Actions for ${name}`} />
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold">
            {preview ? (
              name
            ) : (
              <Link
                href={`/real-estate/properties/${property.slug}`}
                className="outline-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-brand-ink"
              >
                {name}
              </Link>
            )}
          </h3>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-ink-4">
            <MapPinIcon className="size-3.5 shrink-0" />
            {[property.neighbourhood, property.district]
              .filter(Boolean)
              .join(", ") || "Location not set"}
          </p>
        </div>
        {preview ? (
          <p className="text-[13px] text-ink-4">
            {preview.units
              ? `${preview.units} unit${preview.units === 1 ? "" : "s"} · ${formatCompactRWF(preview.rent)} RWF/month listed`
              : "Units are added in step 2"}
          </p>
        ) : occ ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-[13px]">
              <span className="text-ink-3">
                Occupancy{" "}
                <span className="tabular-nums">
                  {occ.occupied}/{occ.total}
                </span>
              </span>
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  toneText[occupancyTone(rate)],
                )}
              >
                {formatPercent(rate)}
              </span>
            </div>
            <ProgressBar
              value={rate}
              tone={occupancyTone(rate)}
              label={`${name} occupancy`}
            />
          </div>
        ) : null}
        {stats && !preview ? (
          <dl className="grid grid-cols-3 gap-2 border-t border-divider pt-3 text-[13px]">
            <div className="min-w-0">
              <dt className="text-xs text-ink-4">Rent / month</dt>
              <dd className="font-semibold tabular-nums">
                {formatCompactRWF(stats.rentRoll)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-ink-4">Collected</dt>
              <dd className="font-semibold tabular-nums">
                {stats.month.due
                  ? formatPercent(stats.month.collected / stats.month.due)
                  : "–"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-ink-4">Landlord</dt>
              <dd className="flex min-w-0 items-center gap-1.5">
                {landlord ? (
                  <PersonAvatar name={landlord.name} size="xs" />
                ) : null}
                <span className="truncate" title={landlord?.name}>
                  {landlord?.name ?? "–"}
                </span>
              </dd>
            </div>
          </dl>
        ) : null}
        {sig ? (
          <Link
            href={sig.href}
            className={cn(
              "relative z-10 mt-auto flex items-center gap-1.5 text-[13px] font-medium hover:underline [&_svg]:size-3.5",
              toneText[sig.tone],
            )}
          >
            {sig.icon}
            {sig.text}
          </Link>
        ) : null}
      </div>
    </article>
  );
}

export function PropertyCardSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-card border border-line bg-surface shadow-xs"
      aria-hidden
    >
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="flex flex-col gap-3 p-4">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
    </div>
  );
}
