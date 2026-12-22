import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { InitialsSquare } from "@/components/ui/identity";
import { cn } from "@/lib/utils";

/** Page title block for list pages: title + count pill + subline + actions. */
export function PageHeader({
  title,
  count,
  description,
  actions,
  back,
  tabs,
  kpis,
  className,
}: {
  title: ReactNode;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  /** Route tabs (LinkTabs) under the title row. */
  tabs?: ReactNode;
  /** KPI strip under the title row (and tabs). */
  kpis?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {back ? (
            <Link
              href={back.href}
              className="mb-2 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
            >
              <ArrowLeftIcon className="size-4" /> {back.label}
            </Link>
          ) : null}
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] leading-tight font-semibold text-balance md:text-[30px]">
              {title}
            </h1>
            {count !== undefined ? (
              <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-sm font-semibold text-brand-ink tabular-nums">
                {count}
              </span>
            ) : null}
          </div>
          {description ? (
            <p className="mt-1 text-sm text-ink-4">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </header>
      {tabs}
      {kpis}
    </div>
  );
}

/** Detail page header: initials square, title, ref subline, status chips, actions (S11, S51). */
export function EntityHeader({
  name,
  title,
  subtitle,
  chips,
  actions,
}: {
  /** Used for the initials square. */
  name?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  chips?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        {name ? <InitialsSquare name={name} size="lg" /> : null}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] leading-tight font-semibold md:text-[28px]">
              {title}
            </h1>
            {chips}
          </div>
          {subtitle ? (
            <p className="mt-1 text-sm text-ink-4">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
