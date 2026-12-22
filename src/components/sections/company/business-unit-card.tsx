"use client";

import {
  ArrowRightIcon,
  Building2Icon,
  ShoppingBagIcon,
  TicketIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "lucide-react";
import Link from "next/link";
import { Panel } from "@/components/blocks/cards";
import { Chip } from "@/components/ui/chip";
import { Money } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { UnitResult } from "@/data/selectors/company";
import { formatPercent } from "@/lib/format";
import { departments } from "@/lib/tones";
import { cn } from "@/lib/utils";

const META = {
  "real-estate": { icon: Building2Icon, href: "/real-estate" },
  events: { icon: TicketIcon, href: "/events" },
  ecommerce: { icon: ShoppingBagIcon, href: "/ecommerce" },
} as const;

/** One business unit's period result: revenue, expenses, profit, labelled margin bar vs last period, and its footnote. Used by S07 and the finance overview. */
export function BusinessUnitCard({ unit }: { unit: UnitResult }) {
  const m = META[unit.department];
  const empty = unit.revenue === 0 && unit.expenses === 0;
  return (
    <Panel
      title={departments[unit.department].label}
      icon={<m.icon />}
      action={
        <Link
          href={m.href}
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
        >
          View <ArrowRightIcon className="size-3.5" aria-hidden />
        </Link>
      }
      className="h-full"
    >
      {empty ? (
        <p className="py-6 text-sm text-ink-4">
          No sales recorded for this period yet.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
            <dt className="text-ink-3">Revenue</dt>
            <dd className="text-right font-medium">
              <Money amount={unit.revenue} unit />
            </dd>
            <dt className="text-ink-3">Expenses</dt>
            <dd className="text-right font-medium">
              <Money amount={unit.expenses} unit />
            </dd>
            <dt className="font-medium text-ink">Profit</dt>
            <dd
              className={cn(
                "text-right font-semibold",
                unit.profit < 0 && "text-danger",
              )}
            >
              <Money amount={unit.profit} unit />
            </dd>
          </dl>
          <div className="mt-3 flex items-center gap-3">
            <ProgressBar
              value={Math.max(0, unit.margin)}
              label={`Margin ${formatPercent(unit.margin)}`}
              tone={unit.margin < 0 ? "danger" : undefined}
              className="h-2"
            />
            <span className="shrink-0 text-xs font-medium text-ink-2 tabular-nums">
              Margin {formatPercent(unit.margin)}
            </span>
            {unit.marginDelta !== undefined ? (
              <Chip tone={unit.marginDelta >= 0 ? "success" : "danger"} className="shrink-0">
                {unit.marginDelta >= 0 ? <TrendingUpIcon className="size-3" aria-hidden /> : <TrendingDownIcon className="size-3" aria-hidden />}
                {unit.marginDelta >= 0 ? "+" : "−"}
                {Math.abs(Math.round(unit.marginDelta * 100))} pts
              </Chip>
            ) : null}
          </div>
        </>
      )}
      <p className="mt-3 border-t border-divider pt-3 text-xs text-ink-3">
        {unit.footnote.text}
        {unit.footnote.alert ? (
          <>
            {" · "}
            <Link
              href={unit.footnote.alert.href}
              className="font-medium text-danger hover:underline"
            >
              {unit.footnote.alert.text}
            </Link>
          </>
        ) : null}
      </p>
    </Panel>
  );
}
