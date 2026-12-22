"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { GlobalSearch, type QuickAction } from "@/components/sections/shared/global-search";
import type { SearchScope } from "@/data/selectors/search";
import { useIsMobile } from "@/hooks/use-mobile";

export type PaletteAction = {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  onSelect: () => void;
};

const searchHref = (q: string, scope: SearchScope) => {
  const p = new URLSearchParams();
  if (q.trim()) p.set("q", q.trim());
  if (scope !== "all") p.set("scope", scope);
  const s = p.toString();
  return `/search${s ? `?${s}` : ""}`;
};

/**
 * S65 Ctrl K / ⌘K / "/": records, people, pages and actions in one ranked, permission-filtered list.
 * Desktop: centred palette with preview. Phone: goes to the full-screen `/search` page instead.
 * `initialQuery` prefills (404 "Search instead").
 */
export function CommandPalette({
  open,
  onOpenChange,
  quickActions = [],
  initialQuery = "",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quickActions?: QuickAction[];
  initialQuery?: string;
}) {
  const router = useRouter();
  const mobile = useIsMobile();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>("all");
  const [seeded, setSeeded] = useState<string | null>(null);

  // Reset when (re)opened with a new prefill — adjust-state-during-render, no effect.
  if (open && seeded !== initialQuery) {
    setSeeded(initialQuery);
    setQuery(initialQuery);
    setScope("all");
  }
  if (!open && seeded !== null) setSeeded(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing =
        !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "/" && !open && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        onOpenChange(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Phone: full-screen page instead of a dialog.
  useEffect(() => {
    if (open && mobile) {
      onOpenChange(false);
      router.push(searchHref(initialQuery, "all"));
    }
  }, [open, mobile, initialQuery, onOpenChange, router]);

  const go = (href: string, newTab?: boolean) => {
    onOpenChange(false);
    if (newTab) window.open(href, "_blank", "noopener");
    else router.push(href);
  };

  return (
    <Dialog open={open && !mobile} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[8vh] flex max-h-[84dvh] w-[calc(100%-2rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(960px,calc(100%-4rem))]"
      >
        <DialogTitle className="sr-only">Search PEC</DialogTitle>
        <DialogDescription className="sr-only">
          Find records, people and pages, or run an action
        </DialogDescription>
        <GlobalSearch
          variant="palette"
          query={query}
          onQueryChange={setQuery}
          scope={scope}
          onScopeChange={setScope}
          onOpen={go}
          onShowAll={() => go(searchHref(query, scope))}
          quickActions={quickActions}
        />
      </DialogContent>
    </Dialog>
  );
}
