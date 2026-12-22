"use client";

import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { occupancy, occupancyByType } from "@/data/selectors";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { occupancyTone, UNIT_STATUS } from "./status";

type Occ = ReturnType<typeof occupancy>;

/**
 * Overall occupancy, a row per property type and the four unit states as links.
 * Counts add up to the total (occupied + vacant + reserved + maintenance = units).
 * Used by S08, S11 and the properties list summary.
 */
export function OccupancyBreakdown({ occupancy: occ, byType, statusHref = (s) => `/real-estate/properties?vacancy=${s}` }: { occupancy: Occ; byType?: ReturnType<typeof occupancyByType>; statusHref?: (status: keyof typeof UNIT_STATUS) => string }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="text-[34px] leading-none font-semibold tabular-nums">{formatPercent(occ.rate)}</div>
        <p className="mt-1 text-[13px] text-ink-4">
          overall occupancy · {occ.occupied} of {occ.total} units
        </p>
      </div>
      {byType?.length ? (
        <ul className="flex flex-col gap-2.5">
          {byType.map((t) => (
            <li key={t.type}>
              <Link href={`/real-estate/properties?type=${t.type}`} className="grid grid-cols-[minmax(0,1fr)_56px_minmax(60px,120px)_40px] items-center gap-3 rounded-control text-[13px] hover:text-brand-ink">
                <span className="truncate">{t.label}</span>
                <span className="text-right text-ink-4 tabular-nums">
                  {t.occupied}/{t.total}
                </span>
                <ProgressBar value={t.rate} tone={occupancyTone(t.rate)} label={`${t.label} occupancy`} />
                <span className="text-right font-medium tabular-nums">{formatPercent(t.rate)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(["occupied", "vacant", "reserved", "maintenance"] as const).map((s) => (
          <li key={s}>
            <Link href={statusHref(s)} className={cn("flex flex-col gap-0.5 rounded-[10px] border border-line px-3 py-2 text-[12px] hover:border-line-strong hover:bg-subtle")}>
              <span className="flex items-center gap-1.5 text-ink-3 [&_svg]:size-3.5" style={{ color: UNIT_STATUS[s].color }}>
                {UNIT_STATUS[s].icon}
                <span className="text-ink-3">{UNIT_STATUS[s].label}</span>
              </span>
              <span className="text-lg font-semibold text-ink tabular-nums">{occ[s]}</span>
            </Link>
          </li>
        ))}
      </ul>
      {occ.vacant ? (
        <Link href={statusHref("vacant")} className="inline-flex items-center gap-1 self-end text-[13px] font-medium text-brand-ink hover:underline">
          View vacant units <ArrowRightIcon className="size-3.5" />
        </Link>
      ) : null}
    </div>
  );
}
