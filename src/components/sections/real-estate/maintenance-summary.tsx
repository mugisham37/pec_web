"use client";

import { WrenchIcon } from "lucide-react";
import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import { PersonAvatar } from "@/components/ui/identity";
import type { MaintenanceTicket } from "@/domain/real-estate";
import type { StatusTone } from "@/lib/tones";

export const PRIORITY_TONE: Record<MaintenanceTicket["priority"], StatusTone> = { urgent: "danger", high: "brand", medium: "warning", low: "neutral" };
const STATUS_LABEL: Record<MaintenanceTicket["status"], string> = { open: "Reported", assigned: "Assigned", "in-progress": "In progress", done: "Done", cancelled: "Cancelled" };

export type MaintenanceRow = { ticket: MaintenanceTicket; place: string; assignee?: string };

/**
 * Four status tiles (reported / assigned / in progress / done this month) and the most urgent
 * open tickets. Used by S08, S11 maintenance tab, S17.
 */
export function MaintenanceSummary({ counts, rows, limit = 3, boardHref = "/real-estate/maintenance" }: { counts: { open: number; assigned: number; inProgress: number; done: number }; rows: MaintenanceRow[]; limit?: number; boardHref?: string }) {
  const tiles = [
    { label: "Reported", value: counts.open, tone: "border-t-warning-fill" },
    { label: "Assigned", value: counts.assigned, tone: "border-t-info" },
    { label: "In progress", value: counts.inProgress, tone: "border-t-brand" },
    { label: "Done this month", value: counts.done, tone: "border-t-success" },
  ];
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-2 gap-2 @md:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={boardHref} className={`flex flex-col rounded-[10px] border border-t-2 border-line px-3 py-2 hover:bg-subtle ${t.tone}`}>
              <span className="text-[12px] text-ink-4">{t.label}</span>
              <span className="text-xl font-semibold tabular-nums">{t.value}</span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length ? (
        <ul className="divide-y divide-divider">
          {rows.slice(0, limit).map((r) => (
            <li key={r.ticket.id} className="flex items-center gap-3 py-2.5 text-[13px]">
              <WrenchIcon className="size-4 shrink-0 text-ink-4" />
              <Link href={`/real-estate/maintenance/${r.ticket.ref}`} className="min-w-0 flex-1 hover:underline">
                <span className="block truncate font-medium">{r.ticket.title}</span>
                <span className="block truncate text-xs text-ink-4">{r.place}</span>
              </Link>
              <Chip tone={PRIORITY_TONE[r.ticket.priority]} className="capitalize">
                {r.ticket.priority === "urgent" ? "Urgent" : STATUS_LABEL[r.ticket.status]}
              </Chip>
              {r.assignee ? <PersonAvatar name={r.assignee} size="xs" /> : <span className="w-6" aria-hidden />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-ink-4">No open maintenance tickets.</p>
      )}
    </div>
  );
}
