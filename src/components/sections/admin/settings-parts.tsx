"use client";

import { useQuery } from "@tanstack/react-query";
import { lastChange } from "@/data/remote/audit";
import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { useCan } from "@/components/auth/session";
import { PageHeader } from "@/components/blocks/entity-header";
import { ChangedMarker } from "@/components/ui/field-state";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";

/** "Last changed 14 Dec by Eric Mugabo" from the newest audit event on these entity types. */
export function useLastChanged(types: string[]) {
  const canAudit = useCan("audit-log", "view");
  // From the audit log, so only roles that may read it see the line.
  return useQuery({ queryKey: ["last-changed", types], queryFn: () => lastChange(types), enabled: canAudit }).data;
}

/** Settings page header: title, sub, and on the right "Last changed … · View in audit log ↗". */
export function SettingsHeader({
  title,
  description,
  types,
  module,
  actions,
}: {
  title: string;
  description: ReactNode;
  types: string[];
  module: string;
  actions?: ReactNode;
}) {
  const last = useLastChanged(types);
  const canAudit = useCan("audit-log", "view");
  const meta = last ? (
    <div className="flex flex-col items-start gap-0.5 text-xs text-ink-4 md:items-end">
      <span>
        Last changed {formatDate(last.at, "medium")} by {last.who}
      </span>
      {canAudit ? (
        <Link
          href={`/audit-log?module=${module}&event=${last.id}`}
          className="inline-flex min-h-6 items-center gap-0.5 font-medium text-brand-ink hover:underline"
        >
          View in audit log <ArrowUpRightIcon aria-hidden className="size-3" />
        </Link>
      ) : null}
    </div>
  ) : null;
  return (
    <PageHeader
      title={title}
      description={description}
      actions={
        actions || meta ? (
          <div className="flex flex-wrap items-center gap-3">
            {meta}
            {actions}
          </div>
        ) : undefined
      }
    />
  );
}

/** Text input that shows "• changed" (with the saved value on hover) while dirty. */
export function ChangedInput({
  changed,
  was,
  className,
  ...input
}: ComponentProps<"input"> & { changed?: boolean; was?: string }) {
  return (
    <InputGroup className={className ?? "h-11 md:h-9"}>
      <InputGroupInput {...input} />
      {changed ? (
        <InputGroupAddon align="inline-end">
          <ChangedMarker was={was || "empty"} />
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
}

/** Panel-shaped skeletons while a settings page loads. */
export function SettingsSkeleton({ panels = 3 }: { panels?: number }) {
  return (
    <div className="flex flex-col gap-5" aria-busy aria-label="Loading">
      <Skeleton className="h-9 w-64" />
      {Array.from({ length: panels }, (_, i) => (
        <Skeleton key={i} className="h-44 w-full rounded-card" />
      ))}
    </div>
  );
}
