"use client";

import { OrgGate } from "@/data/api/org-db";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useCan } from "@/components/auth/session";
import { PageHeader } from "@/components/blocks/entity-header";
import { SettingsNav } from "@/components/blocks/settings";
import { NoAccess } from "@/components/blocks/states";
import { CompanyProfile } from "./company-profile";
import { useSettingsGroups } from "./settings-nav";

/**
 * `/settings` (S57). Phone/tablet: the grouped index as a list, nothing else. Desktop: the index
 * column + Company profile (or, for roles that can't see it, cards of what they can open).
 */
export function SettingsHome() {
  const groups = useSettingsGroups();
  const company = useCan("settings.company", "view");
  if (!groups.length)
    return (
      <NoAccess
        module="Settings"
        title="No settings for your role"
        description="Ask a System admin if you need to change something."
      />
    );
  const pages = groups.flatMap((g) => g.items);
  return (
    <>
      <div className="flex flex-col gap-5 lg:hidden">
        <PageHeader
          title="Settings"
          description="Company, money, workflow and people"
        />
        <nav aria-label="Settings" className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={g.title}>
              <h2 className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-ink-4 uppercase">
                {g.title}
              </h2>
              <ul className="divide-y divide-divider overflow-hidden rounded-card border border-line bg-surface shadow-xs">
                {g.items.map((i) => (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      className="flex min-h-14 items-center gap-3 px-4 py-2.5 outline-none hover:bg-subtle focus-visible:bg-subtle active:bg-subtle"
                    >
                      {i.icon ? (
                        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-brand-tint text-brand-ink">
                          <i.icon aria-hidden className="size-[18px]" />
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium text-ink">
                          {i.label}
                        </span>
                        {i.hint ? (
                          <span className="block truncate text-xs text-ink-4">
                            {i.hint}
                          </span>
                        ) : null}
                      </span>
                      <ChevronRightIcon
                        aria-hidden
                        className="size-4 shrink-0 text-ink-5"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </div>
      <div className="hidden lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[16.5rem_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
          <SettingsNav
            groups={groups}
            activeHref={company ? "/settings/company" : undefined}
          />
        </div>
        <div className="min-w-0">
          {company ? (
            <OrgGate part="org">
              <CompanyProfile />
            </OrgGate>
          ) : (
            <div className="flex flex-col gap-6">
              <PageHeader
                title="Settings"
                description="People, permissions and how work flows through PEC"
              />
              <ul className="grid gap-3 xl:grid-cols-2">
                {pages.map((p) => (
                  <li key={p.href}>
                    <Link
                      href={p.href}
                      className="group flex h-full items-start gap-3 rounded-card border border-line bg-surface p-4 shadow-xs transition-colors hover:border-line-strong"
                    >
                      {p.icon ? (
                        <span className="grid size-10 shrink-0 place-items-center rounded-control bg-brand-tint text-brand-ink">
                          <p.icon className="size-5" />
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-ink">
                          {p.label}
                        </span>
                        <span className="mt-0.5 block text-sm text-ink-4">
                          {p.hint}
                        </span>
                      </span>
                      <ChevronRightIcon className="mt-1 size-4 text-ink-5 group-hover:text-ink" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
