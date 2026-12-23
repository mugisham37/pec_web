"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { IS_API } from "@/data/api/source";
import { http, type Page } from "@/data/http/client";
import type { Notification } from "@/domain/people";

type Row = Pick<Notification, "id" | "title" | "href" | "createdAt" | "readAt">;

/**
 * Bell and approval badge from pec_server: SSE `/events/stream` says when to refetch, polling covers
 * a dropped or buffered stream. Null in demo mode (the store is already live).
 */
export function useLiveBadges(userId: string | undefined) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const enabled = IS_API && Boolean(userId);

  useEffect(() => {
    if (!enabled) return;
    const stream = new EventSource("/api/v1/events/stream");
    stream.onopen = () => setOpen(true);
    stream.onerror = () => setOpen(false); // EventSource reconnects by itself
    stream.addEventListener("notification", () => void client.invalidateQueries({ queryKey: ["live"] }));
    return () => stream.close();
  }, [enabled, client]);

  const data = useQuery({
    queryKey: ["live", userId],
    enabled,
    // Slow even when "open": a proxy can hold an open stream without delivering.
    refetchInterval: open ? 60_000 : 20_000,
    queryFn: async () => {
      const get = async <T,>(url: string, params: object) => (await http.get<Page<T>>(url, { params })).data;
      // shortcut: counts are capped at 100 rows; add count endpoints if anyone gets there.
      const [inbox, unread, approvals] = await Promise.all([
        get<Row>("/me/notifications", { tab: "inbox", limit: 12 }),
        get<Row>("/me/notifications", { tab: "unread", limit: 100 }),
        get<unknown>("/approvals/inbox", { tab: "decide", limit: 100 }),
      ]);
      return { items: inbox.items, unread: unread.items.length, waiting: approvals.items.length };
    },
  }).data;

  return IS_API ? (data ?? { items: [] as Row[], unread: 0, waiting: 0 }) : null;
}
