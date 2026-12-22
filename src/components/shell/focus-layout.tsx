"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { StepCount, StepRail, type RailStep } from "@/components/blocks/steps";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Logo, PersonAvatar } from "@/components/ui/identity";
import { cn } from "@/lib/utils";

/**
 * Top bar for focus flows (setup, later import): logo | title · centre meta · actions · avatar.
 * No sidebar, no search. `mobileMeta`/`mobileActions` replace the centre and actions below md.
 */
export function FocusTopBar({
  title,
  meta,
  mobileMeta,
  actions,
  mobileActions,
  user,
  homeHref = "/",
  className,
}: {
  title: ReactNode;
  meta?: ReactNode;
  mobileMeta?: ReactNode;
  actions?: ReactNode;
  mobileActions?: ReactNode;
  user?: { name: string };
  homeHref?: string;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur md:h-16 md:gap-4 md:px-6",
        className,
      )}
    >
      <Link
        href={homeHref}
        aria-label="PEC home"
        className="shrink-0 rounded-control outline-none focus-visible:ring-3 focus-visible:ring-brand-ring"
      >
        <Logo wordmark={false} className="md:hidden" />
        <Logo className="max-md:hidden" />
      </Link>
      <span aria-hidden className="h-6 w-px bg-line max-sm:hidden" />
      <span className="truncate text-[15px] font-semibold max-sm:hidden">
        {title}
      </span>
      <div className="flex min-w-0 flex-1 justify-center text-sm text-ink-3">
        {meta ? <span className="truncate max-md:hidden">{meta}</span> : null}
        {mobileMeta ? (
          <span className="truncate font-medium text-ink-2 tabular-nums md:hidden">
            {mobileMeta}
          </span>
        ) : null}
      </div>
      {actions ? (
        <div className="flex items-center gap-2 max-md:hidden">{actions}</div>
      ) : null}
      {mobileActions ? (
        <div className="flex items-center md:hidden">{mobileActions}</div>
      ) : null}
      {user ? (
        <div className="flex shrink-0 items-center gap-2 border-line md:border-l md:pl-4">
          <PersonAvatar name={user.name} size="sm" />
          <span className="text-sm font-medium max-lg:hidden">{user.name}</span>
        </div>
      ) : null}
    </header>
  );
}

/**
 * First-run setup shell (S59): FocusTopBar, StepRail at lg+, "Step 3 of 6" + bar below lg,
 * a centred step column and a sticky footer slot (Back · Skip · Continue).
 */
export function SetupLayout({
  steps,
  user,
  onSaveLater,
  title = "Set up PEC",
  help,
  footer,
  children,
}: {
  steps: RailStep[];
  user?: { name: string };
  /** "Save & finish later". */
  onSaveLater?: () => void;
  title?: ReactNode;
  help?: ReactNode;
  /** Usually a StickyFooterBar-like row; stays above the phone safe area. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const current = steps.findIndex((s) => s.state === "current");
  const left = steps.filter(
    (s) => s.state === "current" || s.state === "upcoming",
  ).length;
  const stepOf =
    current >= 0
      ? `Step ${current + 1} of ${steps.length}`
      : `${steps.length} steps`;
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <FocusTopBar
        title={title}
        user={user}
        meta={
          left > 0
            ? `${stepOf} · about ${left} minute${left === 1 ? "" : "s"} left`
            : stepOf
        }
        mobileMeta={
          current >= 0 ? `${current + 1} of ${steps.length}` : undefined
        }
        actions={
          onSaveLater ? (
            <Button variant="outline" onClick={onSaveLater}>
              Save &amp; finish later
            </Button>
          ) : null
        }
        mobileActions={
          onSaveLater ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label="More"
                >
                  <EllipsisVerticalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="min-h-11" onSelect={onSaveLater}>
                  Save &amp; finish later
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null
        }
      />
      <div className="flex flex-1">
        <div className="hidden w-64 shrink-0 border-r border-line bg-subtle lg:block">
          <StepRail
            steps={steps}
            help={help}
            className="sticky top-16 h-[calc(100dvh-4rem)] overflow-y-auto p-5"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-line bg-surface px-4 py-3 md:px-8 lg:hidden">
            <StepCount steps={steps} compact />
          </div>
          <main
            id="main"
            className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 md:py-10 lg:px-8"
          >
            {children}
          </main>
          {footer ? (
            <div className="sticky bottom-(--bottom-nav) z-20 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:px-8">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
