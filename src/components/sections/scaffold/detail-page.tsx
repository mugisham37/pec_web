"use client";

import type { ReactNode } from "react";
import { Tracker, type Step } from "@/components/blocks/timeline";
import { ActionMenu, type ActionItem } from "@/components/ui/action-menu";
import { LinkTabs, type LinkTab } from "@/components/ui/link-tabs";
import { MonoRef } from "@/components/ui/money";
import { cn } from "@/lib/utils";

/**
 * Detail page: EntityHeader, route tabs (child routes), main column and an aside that
 * drops under main below 1280. On phones the primary actions stick to the bottom.
 * Used by S11 S14 S15 S18 S22 S51 S54, lease and order pages.
 */
export function DetailPage({
  header,
  tabs,
  tabsLabel = "Sections",
  banner,
  children,
  aside,
  mobileActions,
}: {
  /** Usually an EntityHeader. */
  header: ReactNode;
  tabs?: LinkTab[];
  tabsLabel?: string;
  banner?: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
  /** Primary actions repeated in a sticky bar on phones (the header's copy hides there). */
  mobileActions?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 md:gap-6",
        mobileActions && "max-md:pb-20",
      )}
    >
      {header}
      {tabs ? <LinkTabs tabs={tabs} label={tabsLabel} /> : null}
      {banner}
      <div
        className={cn(
          "grid gap-6",
          aside && "xl:grid-cols-[minmax(0,1fr)_360px]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        {aside ? (
          <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-24 xl:self-start">
            {aside}
          </aside>
        ) : null}
      </div>
      {mobileActions ? (
        <div className="fixed inset-x-0 bottom-(--bottom-nav) z-30 flex gap-2 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden [&>*]:flex-1">
          {mobileActions}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Header inside a SidePanel or detail card: mono ref, status chip, tags, lifecycle tracker
 * and a ⋯ menu. Used by S27 S29 S31–S36 S39 S41.
 */
export function DetailPanelHeader({
  refText,
  title,
  status,
  tags,
  tracker,
  actions,
  className,
}: {
  refText: string;
  title?: ReactNode;
  /** Status Chip (icon + word + colour). */
  status?: ReactNode;
  tags?: ReactNode;
  tracker?: Step[];
  actions?: ActionItem[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <MonoRef value={refText} copy />
            {status}
          </div>
          {title ? (
            <div className="mt-1 text-lg font-semibold text-balance">
              {title}
            </div>
          ) : null}
          {tags ? (
            <div className="mt-2 flex flex-wrap gap-1.5">{tags}</div>
          ) : null}
        </div>
        {actions?.length ? <ActionMenu items={actions} /> : null}
      </div>
      {tracker ? <Tracker steps={tracker} /> : null}
    </div>
  );
}
