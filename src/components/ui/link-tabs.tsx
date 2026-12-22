"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

export type LinkTab = { href: string; label: string; count?: number };

/** Longest href that is the pathname or a parent of it ("/p/x/units/a" → "/p/x/units"). */
export function activeTabHref(pathname: string, hrefs: string[]): string | undefined {
  return hrefs
    .filter((h) => pathname === h || pathname.startsWith(`${h}/`))
    .sort((a, b) => b.length - a.length)[0];
}

/**
 * Route tabs (detail pages: Overview · Units · Leases …). Active tab comes from the pathname,
 * the row scrolls sideways on phones, ←/→/Home/End move between tabs.
 */
export function LinkTabs({
  tabs,
  label,
  className,
}: {
  tabs: LinkTab[];
  /** Accessible name of the nav, e.g. "Property sections". */
  label: string;
  className?: string;
}) {
  const pathname = usePathname();
  const active = activeTabHref(pathname, tabs.map((t) => t.href));
  const listRef = useRef<HTMLUListElement>(null);

  // Keep the active tab visible when the row overflows on phones.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const links = [...(listRef.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    const next =
      e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    links[(next + links.length) % links.length]?.focus();
  };

  return (
    <nav aria-label={label} className={cn("border-b border-line", className)}>
      <ul
        ref={listRef}
        onKeyDown={onKeyDown}
        className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((t) => {
          const on = t.href === active;
          return (
            <li key={t.href} className="shrink-0">
              <Link
                href={t.href}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  on
                    ? "border-brand text-ink"
                    : "border-transparent text-ink-4 hover:border-line-strong hover:text-ink-2",
                )}
              >
                {t.label}
                {t.count !== undefined ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px] tabular-nums",
                      on ? "bg-brand-tint text-brand-ink" : "bg-neutral-tint text-ink-4",
                    )}
                  >
                    {t.count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
