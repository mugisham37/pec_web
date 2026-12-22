"use client";

import {
  ArrowRightIcon,
  HistoryIcon,
  Link2Icon,
  MessageSquareIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ListCard, Panel } from "@/components/blocks/cards";
import { EmptyState } from "@/components/blocks/states";
import { ActivityTimeline, DiffBlock } from "@/components/blocks/timeline";
import { Button } from "@/components/ui/button";
import { MonoRef } from "@/components/ui/money";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { now } from "@/data/clock";
import { peopleApi, useDb, useMutation } from "@/data/api";
import { commentOf } from "@/data/api/people";
import type { AuditEvent, EntityLink } from "@/domain/index";
import { errorText, notify } from "@/lib/feedback";
import { formatRelative } from "@/lib/format";
import { PanelBoundary, type AsyncProps } from "../scaffold/overview-page";

type Filter = "all" | "comments" | "history";
const show = (v: unknown) =>
  v === null || v === undefined || v === ""
    ? "—"
    : typeof v === "object"
      ? JSON.stringify(v)
      : String(v);

/**
 * History and comments of one record from the audit trail: who did what, when, field diffs,
 * and a comment box (Ctrl+Enter posts). Used on every detail page.
 */
export function ActivityPanel({
  entity,
  entityRef,
  title = "Activity",
  ...state
}: AsyncProps & { entity: EntityLink; entityRef: string; title?: string }) {
  const db = useDb();
  const [filter, setFilter] = useState<Filter>("all");
  const [text, setText] = useState("");
  const post = useMutation(peopleApi.addComment);
  const events = useMemo(
    () =>
      db.auditEvents
        .filter((e) => e.entity.id === entity.id && e.action !== "view")
        .sort((a, b) => b.at.localeCompare(a.at)),
    [db.auditEvents, entity.id],
  );
  const nameOf = (id: string) =>
    db.users.find((u) => u.id === id)?.name ?? "Someone";
  const shown = events.filter((e) =>
    filter === "all"
      ? true
      : filter === "comments"
        ? commentOf(e) !== undefined
        : commentOf(e) === undefined,
  );

  const submit = async () => {
    try {
      await post.run(entity, entityRef, text);
      setText("");
      notify.success("Comment posted");
    } catch (e) {
      notify.error("Couldn't post comment.", {
        description: errorText(e),
        retry: submit,
      });
    }
  };
  const item = (e: AuditEvent) => {
    const comment = commentOf(e);
    const diff =
      comment === undefined && e.diff
        ? Object.entries(e.diff).filter(([k]) => k !== "comment")
        : [];
    return {
      id: e.id,
      actor: nameOf(e.actorId),
      action:
        comment !== undefined
          ? "commented"
          : e.summary.charAt(0).toLowerCase() + e.summary.slice(1),
      time: <time dateTime={e.at}>{formatRelative(e.at, now())}</time>,
      quote:
        comment ??
        (diff.length ? (
          <DiffBlock
            className="mt-1 not-italic"
            changes={diff.map(([field, [before, after]]) => ({
              field,
              before: show(before),
              after: show(after),
            }))}
          />
        ) : undefined),
    };
  };

  return (
    <Panel title={title} icon={<HistoryIcon />}>
      <div className="flex flex-col gap-4">
        <SegmentedControl
          aria-label="Show"
          size="sm"
          value={filter}
          onChange={setFilter}
          segments={[
            { value: "all", label: "All" },
            { value: "comments", label: "Comments" },
            { value: "history", label: "History" },
          ]}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor={`comment-${entity.id}`} className="sr-only">
            Add a comment
          </label>
          <Textarea
            id={`comment-${entity.id}`}
            rows={2}
            placeholder="Add a comment…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim())
                void submit();
            }}
          />
          <div className="flex items-center justify-between text-xs text-ink-4">
            <span className="max-sm:hidden">Ctrl + Enter to post</span>
            <Button
              size="sm"
              variant="outline"
              onClick={submit}
              loading={post.pending}
              disabled={!text.trim()}
            >
              <MessageSquareIcon /> Post
            </Button>
          </div>
        </div>
        <PanelBoundary
          {...state}
          isEmpty={shown.length === 0}
          empty={
            <EmptyState
              className="py-6"
              icon={<HistoryIcon />}
              title={
                filter === "comments" ? "No comments yet" : "No activity yet"
              }
              description={
                filter === "comments"
                  ? "Start the conversation above."
                  : "Changes to this record will show here."
              }
            />
          }
        >
          <ActivityTimeline items={shown.slice(0, 30).map(item)} />
        </PanelBoundary>
      </div>
    </Panel>
  );
}

export type LinkedEntity = {
  id: string;
  kind: string;
  refText: string;
  title: string;
  href: string;
  icon?: ReactNode;
  status?: ReactNode;
};

/** Records linked to this one (lease ↔ unit ↔ invoices ↔ documents). Used by S11 S36 S51 S52. */
export function LinkedEntities({
  title = "Linked records",
  items,
  ...state
}: AsyncProps & { title?: string; items: LinkedEntity[] | undefined }) {
  return (
    <ListCard title={title} icon={<Link2Icon />} count={state.error ? undefined : items?.length}>
      <PanelBoundary
        {...state}
        isEmpty={!items?.length}
        empty={<p className="py-3 text-sm text-ink-4">Nothing linked yet.</p>}
      >
        {(items ?? []).map((l) => (
          <Link
            key={l.id}
            href={l.href}
            className="group flex items-center gap-3 py-2.5 outline-offset-2"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-sunken text-ink-3 [&_svg]:size-4">
              {l.icon ?? <Link2Icon />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink group-hover:underline">
                {l.title}
              </span>
              <span className="flex items-center gap-2 text-xs text-ink-4">
                {l.kind} <MonoRef value={l.refText} />
              </span>
            </span>
            {l.status}
            <ArrowRightIcon className="size-4 text-ink-5" aria-hidden />
          </Link>
        ))}
      </PanelBoundary>
    </ListCard>
  );
}
