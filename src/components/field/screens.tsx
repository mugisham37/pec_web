"use client";

import { ClockButton } from "@/components/sections/shared-v2/hr";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BikeIcon, BoxesIcon, ScanLineIcon, StoreIcon, WrenchIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Loadable } from "@/components/blocks/loadable";
import { EmptyState, OfflineBanner } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { http, type Page } from "@/data/http/client";
import { useOnline } from "@/hooks/use-online";
import { formatDate } from "@/lib/format";
import { sendQueued } from "@/data/remote/upload";
import { flush, outbox } from "@/lib/outbox";

/** Registers the service worker and sends what was queued while offline. */
export function FieldRuntime() {
  const online = useOnline();
  const [waiting, setWaiting] = useState(0);
  const client = useQueryClient();
  useEffect(() => {
    void navigator.serviceWorker?.register("/sw.js", { scope: "/field" });
    void navigator.serviceWorker?.ready.then((r) => {
      const loaded = performance.getEntriesByType("resource").map((e) => e.name);
      r.active?.postMessage({ precache: [location.href, ...loaded.filter((u) => u.startsWith(location.origin) && !u.includes("/api/"))] });
    });
  }, []);
  useEffect(() => {
    void (async () => {
      if (online) await flush(outbox, sendQueued);
      setWaiting((await outbox.all()).length);
      if (online) await client.invalidateQueries({ queryKey: ["field"] });
    })().catch(() => {});
  }, [online, client]);
  return (
    <>
      {online ? null : <OfflineBanner />}
      {waiting ? <p role="status" className="bg-warning-tint px-4 py-2 text-sm text-warning">{waiting} change(s) waiting to be sent.</p> : null}
    </>
  );
}

type WorkItem = { id: string; title: string; status: string; dueAt?: string; kind?: string; href?: string };

/** Only the door app has its screens today; the others arrive with their modules (plan §12). */
const APPS = [
  { name: "Caretaker", icon: WrenchIcon, href: "/field/caretaker" },
  { name: "Door", icon: ScanLineIcon, href: "/field/door" },
  { name: "Box-office till", icon: StoreIcon, href: "/events/sell" },
  { name: "Rider", icon: BikeIcon, href: "/field/rider" },
  { name: "Stock count", icon: BoxesIcon, href: "/field/stock" },
];

export function FieldHome() {
  const q = useQuery({ queryKey: ["field", "work-items"], queryFn: async () => (await http.get<Page<WorkItem>>("/work-items", { params: { mine: true } })).data });
  return (
    <div className="space-y-6 p-4">
      <h1 className="text-title">Today</h1>
      <ClockButton source="field" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {APPS.map((a) => {
          const body = (
            <>
              <a.icon className="size-7" />
              <span className="font-medium">{a.name}</span>
              {a.href ? null : <span className="text-xs text-ink-4">Coming soon</span>}
            </>
          );
          const cls = "flex h-28 flex-col items-center justify-center gap-1 rounded-panel border border-line bg-surface";
          return <li key={a.name}>{a.href ? <Link href={a.href} className={cls}>{body}</Link> : <div aria-disabled className={`${cls} opacity-60`}>{body}</div>}</li>;
        })}
      </ul>
      <h2 className="font-semibold">My work</h2>
      <Loadable q={q}>
        {(d) =>
          d.items.length ? (
            <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
              {d.items.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 p-4">
                  <span>
                    <span className="font-medium">{w.title}</span>
                    {w.dueAt ? <span className="block text-sm text-ink-4">Due {formatDate(w.dueAt, "datetime")}</span> : null}
                  </span>
                  <Badge variant="neutral">{w.status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No jobs assigned to you" />
          )
        }
      </Loadable>
    </div>
  );
}
