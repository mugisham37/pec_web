"use client";

import {
  CheckIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  SettingsIcon,
  UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useSession } from "@/components/auth/session";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Logo, PersonAvatar, PixelMark } from "@/components/ui/identity";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { activeHref, type NavSection } from "@/lib/nav";

export type WorkspaceOption = { id: string; name: string; color: string };
export type CurrentUser = { name: string; email: string; role: string };

/** Workspace switcher: Finance / Real estate / Events / E-commerce. */
function WorkspaceSwitcher({
  workspaces,
  current,
  onChange,
}: {
  workspaces: WorkspaceOption[];
  current: string;
  onChange?: (id: string) => void;
}) {
  const ws = workspaces.find((w) => w.id === current) ?? workspaces[0];
  if (!ws) return <Logo />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          className="data-[state=open]:bg-surface data-[state=open]:shadow-button"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-control border border-line bg-surface shadow-button">
            <PixelMark className="size-3.5" color={ws.color} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
            <span className="truncate text-sm font-semibold">PEC</span>
            <span className="truncate text-xs text-ink-4">{ws.name}</span>
          </span>
          <ChevronsUpDownIcon className="size-4 text-ink-4" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="text-xs text-ink-4">
          Workspaces
        </DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} onSelect={() => onChange?.(w.id)}>
            <span
              className="size-2.5 rounded-full"
              style={{ background: w.color }}
            />
            {w.name}
            {w.id === ws.id ? <CheckIcon className="ml-auto size-4" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserCard({ user, menuExtra }: { user: CurrentUser; menuExtra?: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg">
          <PersonAvatar name={user.name} />
          <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="truncate text-xs text-ink-4">{user.role}</span>
          </span>
          <ChevronsUpDownIcon className="size-4 text-ink-4" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <UserMenuContent user={user} side="right" extra={menuExtra} />
    </DropdownMenu>
  );
}

export function UserMenuContent({
  user,
  side = "bottom",
  extra,
}: {
  user: CurrentUser;
  side?: "right" | "bottom";
  /** Extra items above Sign out (dev View as / Reset). */
  extra?: ReactNode;
}) {
  return (
    <DropdownMenuContent side={side} align="end" className="w-60">
      <DropdownMenuLabel className="font-normal">
        <div className="text-sm font-medium">{user.name}</div>
        <div className="truncate text-xs text-ink-4">{user.email}</div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link href="/profile">
          <UserIcon /> Profile
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/settings">
          <SettingsIcon /> Settings
        </Link>
      </DropdownMenuItem>
      {extra}
      <DropdownMenuSeparator />
      <SignOutItem />
    </DropdownMenuContent>
  );
}

/**
 * 240 px sidebar, collapses to a 64 px icon rail (Ctrl B), off-canvas drawer on phones.
 * Exactly one row is active (longest matching href).
 */
export function AppSidebar({
  sections,
  workspaces,
  workspace,
  onWorkspaceChange,
  user,
  menuExtra,
}: {
  sections: NavSection[];
  workspaces: WorkspaceOption[];
  workspace: string;
  onWorkspaceChange?: (id: string) => void;
  user: CurrentUser;
  menuExtra?: ReactNode;
}) {
  const pathname = usePathname();
  const active = activeHref(
    pathname,
    sections.flatMap((s) => s.items.map((i) => i.href)),
  );
  return (
    <Sidebar collapsible="icon" className="border-line [&_[data-slot=sidebar-inner]]:bg-subtle">
      <SidebarHeader className="p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <WorkspaceSwitcher
              workspaces={workspaces}
              current={workspace}
              onChange={onWorkspaceChange}
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {sections.map((section) => (
          <SidebarGroup key={section.title}>
            <SidebarGroupLabel className="eyebrow h-7">
              {section.title}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) => {
                  const on = item.href === active;
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={on}
                        tooltip={item.label}
                        className="h-9 border border-transparent text-ink-3 hover:bg-ink/5 hover:text-ink data-[active=true]:border-line data-[active=true]:bg-surface data-[active=true]:font-medium data-[active=true]:text-ink data-[active=true]:shadow-button data-[active=true]:[&_svg]:text-brand"
                      >
                        <Link
                          href={item.href}
                          aria-current={on ? "page" : undefined}
                        >
                          {Icon ? <Icon /> : null}
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {item.badge ? (
                        <SidebarMenuBadge className="rounded-[6px] border border-brand/20 bg-brand-tint text-[11px] text-brand-ink">
                          {item.badge}
                        </SidebarMenuBadge>
                      ) : null}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-line p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <UserCard user={user} menuExtra={menuExtra} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Clears the session and lands on /sign-in. */
function SignOutItem() {
  const { signOut } = useSession();
  const router = useRouter();
  return (
    <DropdownMenuItem
      onSelect={() => {
        sessionStorage.setItem("pec:signed-out", "1");
        signOut();
        router.replace("/sign-in");
      }}
    >
      <LogOutIcon /> Sign out
    </DropdownMenuItem>
  );
}
