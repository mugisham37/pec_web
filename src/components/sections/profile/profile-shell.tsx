"use client";

import { useOrgDb } from "@/data/api/org-db";
import {
  BellIcon,
  CalendarClockIcon,
  ListIcon,
  MonitorIcon,
  ShieldCheckIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useSession } from "@/components/auth/session";
import type { SettingsNavEntry } from "@/components/blocks/settings";
import { ProfileLayout } from "@/components/shell/layouts";
import { Badge } from "@/components/ui/badge";
import { preferencesOf } from "@/data/api/profile";
import { today } from "@/data/clock";
import { ROLE_LABELS, type User } from "@/domain/people";
import { formatDate } from "@/lib/format";
import { departments } from "@/lib/tones";

/** "Finance", "Events & ticketing": the department, or the team a company-wide role belongs to. */
export function departmentLabel(u: Pick<User, "department" | "role">) {
  if (u.department) return departments[u.department].label;
  if (u.role === "finance-manager" || u.role === "accountant") return "Finance";
  if (u.role === "system-admin") return "Administration";
  return "Company-wide";
}

/** My-profile layout (S58): identity card + page list, a Select on phones. */
export function ProfileShell({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const db = useOrgDb();
  if (!user) return null;
  const ooo = preferencesOf(db, user).outOfOffice;
  const live = ooo && ooo.to >= today() ? ooo : undefined;
  const on = live && live.from <= today();
  const items: SettingsNavEntry[] = [
    {
      href: "/profile/security",
      label: "Profile & security",
      icon: ShieldCheckIcon,
    },
    { href: "/profile/notifications", label: "Notifications", icon: BellIcon },
    {
      href: "/profile/out-of-office",
      label: "Out of office",
      icon: CalendarClockIcon,
      badge: live ? (
        <Badge variant={on ? "brand" : "warning"}>{on ? "On" : "Set"}</Badge>
      ) : undefined,
    },
    { href: "/profile/display", label: "Display", icon: MonitorIcon },
    { href: "/profile/activity", label: "My activity", icon: ListIcon },
  ];
  return (
    <ProfileLayout
      person={{
        name: user.name,
        role: ROLE_LABELS[user.role],
        department: departmentLabel(user),
        email: user.email,
        away: on ? (
          <Badge variant="brand">
            Away until {formatDate(live.to, "medium")}
          </Badge>
        ) : undefined,
      }}
      items={items}
    >
      {children}
    </ProfileLayout>
  );
}
