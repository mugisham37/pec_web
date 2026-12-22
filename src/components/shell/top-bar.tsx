"use client";

import { BellIcon, PlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PersonAvatar } from "@/components/ui/identity";
import { Kbd } from "@/components/ui/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { UserMenuContent, type CurrentUser } from "./app-sidebar";

export type Crumb = { label: string; href?: string };
export type NewMenuItem = {
  label: string;
  href?: string;
  onSelect?: () => void;
  icon?: ReactNode;
  group?: string;
};
export type Notification = {
  id: string;
  title: ReactNode;
  time: ReactNode;
  unread?: boolean;
  href?: string;
};

function NewMenu({ items }: { items: NewMenuItem[] }) {
  const groups = [...new Set(items.map((i) => i.group ?? ""))];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <PlusIcon /> <span className="max-sm:sr-only">New</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {groups.map((g, gi) => (
          <Fragment key={g}>
            {gi > 0 ? <DropdownMenuSeparator /> : null}
            {g ? (
              <DropdownMenuLabel className="text-xs text-ink-4">
                {g}
              </DropdownMenuLabel>
            ) : null}
            {items
              .filter((i) => (i.group ?? "") === g)
              .map((i) =>
                i.href ? (
                  <DropdownMenuItem key={i.label} asChild>
                    <Link href={i.href}>
                      {i.icon}
                      {i.label}
                    </Link>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem key={i.label} onSelect={i.onSelect}>
                    {i.icon}
                    {i.label}
                  </DropdownMenuItem>
                ),
              )}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NotificationBell({
  items,
  onMarkAllRead,
}: {
  items: Notification[];
  onMarkAllRead?: () => void;
}) {
  const unread = items.filter((n) => n.unread).length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          aria-label={
            unread ? `Notifications, ${unread} unread` : "Notifications"
          }
          className="relative"
        >
          <BellIcon />
          {unread ? (
            <span className="absolute top-2 right-2 size-2 rounded-full bg-danger ring-2 ring-surface" />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-sm font-semibold">Notifications</span>
          {unread && onMarkAllRead ? (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-medium text-brand-ink hover:underline"
            >
              Mark all as read
            </button>
          ) : null}
        </div>
        <ul className="max-h-96 divide-y divide-divider overflow-y-auto">
          {items.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-ink-4">
              You&apos;re all caught up
            </li>
          ) : null}
          {items.map((n) => {
            const body = (
              <div
                className={cn(
                  "flex gap-3 px-4 py-3 text-sm hover:bg-subtle",
                  !n.unread && "text-ink-4",
                )}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    n.unread ? "bg-brand" : "bg-transparent",
                  )}
                />
                <div className="min-w-0">
                  <div>{n.title}</div>
                  <div className="text-xs text-ink-4">{n.time}</div>
                </div>
              </div>
            );
            return (
              <li key={n.id}>
                {n.href ? <Link href={n.href}>{body}</Link> : body}
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** 64 px top bar: menu toggle, breadcrumb, search (opens Ctrl K), New, bell, user. */
export function TopBar({
  crumbs = [],
  onSearch,
  newItems = [],
  notifications = [],
  onMarkAllRead,
  user,
  menuExtra,
}: {
  menuExtra?: ReactNode;
  crumbs?: Crumb[];
  onSearch: () => void;
  newItems?: NewMenuItem[];
  notifications?: Notification[];
  onMarkAllRead?: () => void;
  user: CurrentUser;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 glass border-b border-line px-4 md:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="data-vertical:h-5 data-vertical:self-center max-md:hidden" />
      <Breadcrumb className="min-w-0 max-md:hidden">
        <BreadcrumbList>
          {crumbs.map((c, i) => (
            <Fragment key={i}>
              {i > 0 ? <BreadcrumbSeparator /> : null}
              <BreadcrumbItem>
                {c.href && i < crumbs.length - 1 ? (
                  <BreadcrumbLink asChild>
                    <Link href={c.href}>{c.label}</Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage className="truncate">
                    {c.label}
                  </BreadcrumbPage>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex-1" />
      <button
        type="button"
        onClick={onSearch}
        className="flex h-9 items-center gap-2 rounded-control border border-line bg-surface shadow-xs px-3 text-sm text-ink-5 hover:border-line-strong md:w-72 lg:w-96"
      >
        <SearchIcon className="size-4" />
        <span className="flex-1 text-left max-md:sr-only">Search…</span>
        <Kbd className="max-md:hidden">Ctrl K</Kbd>
      </button>
      {newItems.length ? <NewMenu items={newItems} /> : null}
      <NotificationBell items={notifications} onMarkAllRead={onMarkAllRead} />
      <DropdownMenu>
        <DropdownMenuTrigger className="rounded-full" aria-label="Account menu">
          <PersonAvatar name={user.name} size="md" />
        </DropdownMenuTrigger>
        <UserMenuContent user={user} extra={menuExtra} />
      </DropdownMenu>
    </header>
  );
}
