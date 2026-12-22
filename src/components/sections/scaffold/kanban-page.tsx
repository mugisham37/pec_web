"use client";

import { ArrowRightLeftIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  KanbanBoard,
  type BoardColumn,
  type BoardItem,
} from "@/components/blocks/schedule";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { PanelBoundary, type AsyncProps } from "./overview-page";

/** The keyboard and touch alternative to dragging (plan §5: every drag has a menu). */
export function MoveToMenu({
  columns,
  current,
  onMove,
  itemName,
}: {
  columns: BoardColumn[];
  current: string;
  onMove: (column: string) => void;
  itemName: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Move ${itemName} to…`}
          // Keep the board's drag sensor from grabbing the press.
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <ArrowRightLeftIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Move to…</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {columns.map((c) => (
          <DropdownMenuItem
            key={c.id}
            disabled={c.id === current}
            onSelect={() => onMove(c.id)}
          >
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: c.color ?? "var(--ink-4)" }}
            />
            {c.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Status board: drag between columns on desktop, grouped list on phones, and a "Move to…"
 * menu on every card for keyboard users. `onMove` gets one call per moved card.
 * Used by S17 maintenance, S18 sales pipeline and the orders board.
 */
export function KanbanPage<T extends BoardItem>({
  columns,
  items,
  onMove,
  renderCard,
  empty,
  ...state
}: AsyncProps & {
  columns: BoardColumn[];
  items: T[];
  onMove: (itemId: string, column: string) => void;
  renderCard: (item: T) => ReactNode;
  empty?: ReactNode;
}) {
  const mobile = useIsMobile();
  const card = (item: T) => (
    // The menu floats top-right so cards keep their full width; cards leave that corner free.
    <div className="relative">
      {renderCard(item)}
      <div className="absolute -top-1 -right-1">
        <MoveToMenu
          columns={columns}
          current={item.column}
          itemName={item.name}
          onMove={(c) => onMove(item.id, c)}
        />
      </div>
    </div>
  );
  const skeleton = (
    <div className="grid grid-flow-col auto-cols-[minmax(240px,1fr)] gap-4 overflow-hidden">
      {columns.slice(0, 4).map((c) => (
        <div key={c.id} role="status" aria-label="Loading" className="flex h-64 flex-col gap-2 rounded-card border border-line bg-subtle p-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
        </div>
      ))}
    </div>
  );
  return (
    <PanelBoundary
      {...state}
      isEmpty={items.length === 0}
      empty={empty}
      skeleton={skeleton}
    >
      {mobile ? (
        <div className="flex flex-col gap-5">
          {columns.map((c) => {
            const list = items.filter((i) => i.column === c.id);
            return (
              <section key={c.id} aria-label={c.name}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ background: c.color ?? "var(--ink-4)" }}
                  />
                  {c.name}
                  <span className="text-xs font-normal text-ink-4 tabular-nums">
                    {list.length}
                  </span>
                  {c.meta ? <span className="ml-auto text-xs font-normal text-ink-3">{c.meta}</span> : null}
                </h3>
                {list.length === 0 ? (
                  <p className="rounded-card border border-dashed border-line px-4 py-3 text-[13px] text-ink-4">
                    Nothing here
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {list.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-[12px] border border-line bg-surface p-3 shadow-xs"
                      >
                        {card(item)}
                      </li>
                    ))}
                  </ul>
                )}
                {c.footer ? <div className="mt-2">{c.footer}</div> : null}
              </section>
            );
          })}
        </div>
      ) : (
        <KanbanBoard
          columns={columns}
          items={items}
          renderCard={card}
          onItemsChange={(next) => {
            for (const n of next) {
              const before = items.find((i) => i.id === n.id);
              if (before && before.column !== n.column) onMove(n.id, n.column);
            }
          }}
        />
      )}
    </PanelBoundary>
  );
}
