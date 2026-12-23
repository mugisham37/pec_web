"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/components/auth/session";
import { Button } from "@/components/ui/button";
import { supportSession, endSupport } from "@/data/platform";
import { publicHttp, read } from "@/data/public/client";
import { impersonating } from "@/data/remote/me";
import { cn } from "@/lib/utils";

type Banner = { id: string; message: string; level: "info" | "warning" };

type Status = { outages: { provider: string; label: string }[] };

/** Platform announcements (plan S157) and provider outages. Silent when there are none or the API is down. */
export function AnnouncementBanner({ surface }: { surface: "console" | "site" | "account" }) {
  const q = useQuery({
    queryKey: ["announcements", surface],
    queryFn: () => read<Banner[]>(publicHttp, "/announcements", { surface }),
    refetchInterval: 5 * 60_000,
    retry: false,
  });
  const status = useQuery({
    queryKey: ["provider-status"],
    queryFn: () => read<Status>(publicHttp, "/status"),
    refetchInterval: 60_000,
    retry: false,
  });
  const down = status.data?.outages.map((o) => o.label).join(", ");
  const items: Banner[] = [...(down ? [{ id: "outage", level: "warning" as const, message: `${down} is having problems right now. Try again shortly.` }] : []), ...(q.data ?? [])];
  return items.map((a) => (
    <p key={a.id} role={a.level === "warning" ? "alert" : "status"} className={cn("border-b border-line px-4 py-2 text-center text-sm font-medium", a.level === "warning" ? "bg-warning-tint text-warning" : "bg-brand-tint text-brand-ink")}>
      {a.message}
    </p>
  ));
}

/** Shown in the console while a platform user is inside a company (S152). */
export function SupportBanner() {
  const { user } = useSession();
  const active = Boolean(user && impersonating);
  const q = useQuery({ queryKey: ["support-session", user?.id], queryFn: supportSession, enabled: active });
  const s = q.data?.session;
  if (!active || !s) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 border-b border-line bg-warning-tint px-4 py-2 text-sm text-warning">
      <span>
        Support session in <strong>{s.company}</strong> as {s.user} · {s.readOnly ? "read-only" : "changes allowed"} · {s.reason}
      </span>
      <Button variant="outline" size="sm" onClick={() => void endSupport().then(() => location.reload())}>
        End session
      </Button>
    </div>
  );
}
