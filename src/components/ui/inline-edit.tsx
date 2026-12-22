"use client";

import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Heading that becomes an input on click; Enter saves, Escape cancels (rule titles, report names). */
export function InlineEditTitle({
  value,
  onSave,
  className,
}: {
  value: string;
  onSave: (value: string) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing)
    return (
      <button
        type="button"
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        className={cn(
          "group inline-flex items-center gap-2 rounded-[8px] px-1 text-left font-semibold hover:bg-subtle",
          className,
        )}
      >
        {value}
        <PencilIcon
          className="size-3.5 text-ink-5 opacity-0 group-hover:opacity-100"
          aria-hidden
        />
      </button>
    );
  const commit = () => {
    const v = draft.trim();
    if (v && v !== value) onSave(v);
    setEditing(false);
  };
  return (
    <input
      autoFocus
      aria-label="Title"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setEditing(false);
      }}
      className={cn(
        "rounded-[8px] border border-brand px-2 py-1 font-semibold outline-none ring-3 ring-brand-ring",
        className,
      )}
    />
  );
}
