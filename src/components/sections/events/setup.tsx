"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ClockIcon,
  CopyIcon,
  EyeIcon,
  GripVerticalIcon,
  InfoIcon,
  LightbulbIcon,
  MapPinIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useCan } from "@/components/auth/session";
import { StickyFooterBar } from "@/components/blocks/bars";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { ErrorState } from "@/components/blocks/states";
import {
  DraftStatus,
  useAutosave,
} from "@/components/sections/scaffold/wizard-page";
import { ReadinessChecklist } from "@/components/sections/shared/checklists";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { IsoDatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import { ToggleRow } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { eventsApi, useQuery } from "@/data/api";
import type {
  BasicsInput,
  CategoryInput,
  EventDetail,
} from "@/data/api/events";
import { addDays, today } from "@/data/clock";
import {
  BUDGET_LABEL,
  EVENT_TYPE_LABEL,
  eventTime,
  revenueProjection,
} from "@/data/selectors";
import type { Event, EventBudgetLine } from "@/domain/events";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatPercent,
  formatRWF,
  formatSignedRWF,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { categoryColor, EventPoster, TicketSplitBar } from "./parts";

export const SETUP_STEPS = [
  { id: "basics", label: "Basics", hint: "Name, date, venue" },
  { id: "tickets", label: "Tickets", hint: "Categories, prices, limits" },
  { id: "budget", label: "Budget", hint: "Planned costs by category" },
  { id: "documents", label: "Documents", hint: "Venue, permits, quotes" },
  { id: "review", label: "Review", hint: "Check and publish" },
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number]["id"];
const CATS = Object.keys(BUDGET_LABEL) as EventBudgetLine["category"][];

type Cat = CategoryInput & { key: string };
type Draft = {
  basics: BasicsInput;
  categories: Cat[];
  free: boolean;
  checkout: NonNullable<Event["checkout"]>;
  budget: Partial<Record<EventBudgetLine["category"], number>>;
};
let keySeq = 0;
const k = () => `c${++keySeq}`;

const TEMPLATES: Record<string, (b: BasicsInput) => Omit<Cat, "key">[]> = {
  "VIP · Regular · Early Bird": (b) => [
    {
      name: "VIP",
      price: 40_000,
      quantity: Math.round(b.capacity * 0.125),
      salesStart: today(),
      salesEnd: b.date,
      perks: "Lounge · 2 drinks",
      maxPerOrder: 4,
      gate: "Gate 2",
    },
    {
      name: "Regular",
      price: 15_000,
      quantity: Math.round(b.capacity * 0.7),
      salesStart: today(),
      salesEnd: b.date,
      maxPerOrder: 10,
    },
    {
      name: "Early Bird",
      price: 10_000,
      quantity:
        b.capacity -
        Math.round(b.capacity * 0.125) -
        Math.round(b.capacity * 0.7),
      salesStart: today(),
      salesEnd: addDays(b.date, -17) < today() ? b.date : addDays(b.date, -17),
      maxPerOrder: 10,
    },
  ],
  Student: (b) => [
    {
      name: "Student",
      price: 5_000,
      quantity: Math.round(b.capacity * 0.1),
      salesStart: today(),
      salesEnd: b.date,
      description: "Show a valid student card at the door.",
      maxPerOrder: 2,
    },
  ],
  "Table of 10": (b) => [
    {
      name: "Table of 10",
      price: 1_000_000,
      quantity: 5,
      salesStart: today(),
      salesEnd: b.date,
      perks: "Private table for 10",
      maxPerOrder: 1,
    },
  ],
};

/** Inline field errors for the tickets step; `total` is a form-level blocker. */
export function validateCategories(
  cats: CategoryInput[],
  capacity: number,
  eventDate: string,
  free: boolean,
) {
  const errors: Record<
    number,
    Partial<
      Record<"name" | "price" | "quantity" | "salesEnd" | "maxPerOrder", string>
    >
  > = {};
  const names = new Map<string, number>();
  cats.forEach((c, i) => {
    const e: (typeof errors)[number] = {};
    const n = c.name.trim().toLowerCase();
    if (!n) e.name = "Enter a category name.";
    else if (names.has(n))
      e.name = `A category called '${c.name.trim()}' already exists.`;
    names.set(n, i);
    if (!free && (!Number.isInteger(c.price) || c.price <= 0))
      e.price = "Enter a price in RWF (whole numbers).";
    else if (!free && c.price < 100)
      e.price = "Price must be at least 100 RWF.";
    if (!Number.isInteger(c.quantity) || c.quantity < 1)
      e.quantity = "Enter how many tickets to sell.";
    if (c.salesEnd < c.salesStart) e.salesEnd = "End must be after start.";
    else if (c.salesEnd > eventDate)
      e.salesEnd = `Sales must end before the event starts (${new Date(`${eventDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}).`;
    if (
      c.maxPerOrder !== undefined &&
      (c.maxPerOrder < 1 || c.maxPerOrder > c.quantity)
    )
      e.maxPerOrder = "Must be between 1 and the category quantity.";
    if (Object.keys(e).length) errors[i] = e;
  });
  const total = cats.reduce((s, c) => s + (c.quantity || 0), 0);
  const overBy = total - capacity;
  return {
    errors,
    total,
    overBy,
    ok: !Object.keys(errors).length && overBy <= 0 && (free || cats.length > 0),
  };
}

function SortableRow({
  id,
  children,
}: {
  id: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "relative z-10 opacity-80")}
    >
      {children(
        <button
          type="button"
          aria-label="Drag to reorder"
          className="cursor-grab touch-none rounded p-1 text-ink-5 hover:bg-subtle hover:text-ink-3"
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon className="size-4" />
        </button>,
      )}
    </li>
  );
}

const fmtDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });

/**
 * Ticket categories: collapsed summaries (drag or Move up/down to reorder), one expanded form at a
 * time, price chips from past events, templates. Used by S21 and the event's Tickets edit.
 */
export function TicketCategoryEditor({
  categories,
  onChange,
  capacity,
  eventDate,
  free,
  priceChips,
  sold = {},
  showErrors,
}: {
  categories: Cat[];
  onChange: (c: Cat[]) => void;
  capacity: number;
  eventDate: string;
  free: boolean;
  priceChips: number[];
  sold?: Record<string, number>;
  showErrors?: boolean;
}) {
  const [open, setOpen] = useState<string | undefined>(
    categories.length ? undefined : undefined,
  );
  const [removing, setRemoving] = useState<Cat>();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const v = validateCategories(categories, capacity, eventDate, free);
  const set = (key: string, patch: Partial<Cat>) =>
    onChange(categories.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  const move = (i: number, d: number) =>
    onChange(arrayMove(categories, i, i + d));
  const remove = (c: Cat) => {
    const before = categories;
    onChange(categories.filter((x) => x.key !== c.key));
    toastUndo(`${c.name || "Category"} removed`, () => onChange(before));
  };
  const add = () => {
    const c: Cat = {
      key: k(),
      name: "",
      price: free ? 0 : (priceChips[1] ?? 10_000),
      quantity: Math.max(1, capacity - v.total),
      salesStart: today(),
      salesEnd: eventDate,
      maxPerOrder: 10,
    };
    onChange([...categories, c]);
    setOpen(c.key);
    setTimeout(() => document.getElementById(`cat-${c.key}-name`)?.focus(), 50);
  };
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = categories.findIndex((c) => c.key === e.active.id);
    const to = categories.findIndex((c) => c.key === e.over!.id);
    onChange(arrayMove(categories, from, to));
  };

  return (
    <div className="flex flex-col gap-3">
      {!categories.length ? (
        <div className="rounded-card border border-dashed border-line-strong bg-subtle px-4 py-8 text-center">
          <p className="font-medium">No ticket categories yet</p>
          <p className="mt-1 text-sm text-ink-4">
            Add at least one category, or mark this as a free event.
          </p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={categories.map((c) => c.key)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="flex flex-col gap-2.5">
              {categories.map((c, i) => {
                const err = showErrors ? v.errors[i] : undefined;
                const expanded = open === c.key || Boolean(err);
                const soldN = c.id ? (sold[c.id] ?? 0) : 0;
                const next = categories[i + 1];
                const overlapInfo =
                  next && c.salesEnd < next.salesStart
                    ? `${c.name || "This category"} ends ${fmtDay(c.salesEnd)}, ${next.name || "the next"} starts ${fmtDay(next.salesStart)} — no overlap.`
                    : undefined;
                return (
                  <SortableRow key={c.key} id={c.key}>
                    {(handle) => (
                      <div
                        className={cn(
                          "rounded-card border bg-surface shadow-xs",
                          expanded
                            ? "border-brand/40 ring-3 ring-brand-ring/40"
                            : "border-line",
                          err && "border-danger/40",
                        )}
                      >
                        <div className="flex items-center gap-2 px-2 py-2.5 md:px-3">
                          {handle}
                          <span
                            className="h-8 w-1 rounded-full"
                            style={{ background: categoryColor(i) }}
                            aria-hidden
                          />
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() =>
                              setOpen(expanded ? undefined : c.key)
                            }
                            className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-left"
                          >
                            <span className="font-semibold">
                              {c.name || "Untitled category"}
                            </span>
                            {c.perks ? (
                              <Chip tone="neutral" className="max-sm:hidden">
                                {c.perks}
                              </Chip>
                            ) : null}
                            {c.salesEnd < eventDate ? (
                              <Chip tone="warning">
                                Ends {fmtDay(c.salesEnd)}
                              </Chip>
                            ) : null}
                            <span className="ml-auto text-right text-[13px] tabular-nums max-sm:w-full max-sm:text-left">
                              <span className="font-semibold">
                                {free ? "Free" : formatRWF(c.price, true)}
                              </span>{" "}
                              × {c.quantity.toLocaleString("en-US")} tickets
                              {!free ? (
                                <span className="text-ink-4">
                                  {" "}
                                  · {formatRWF(c.price * c.quantity)}
                                </span>
                              ) : null}
                              <span className="block text-xs text-ink-4">
                                Sales {fmtDay(c.salesStart)} –{" "}
                                {fmtDay(c.salesEnd)}
                              </span>
                            </span>
                          </button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${c.name || "category"}`}
                            onClick={() =>
                              setOpen(expanded ? undefined : c.key)
                            }
                          >
                            <PencilIcon />
                          </Button>
                          <ActionMenu
                            label={`Actions for ${c.name || "category"}`}
                            items={[
                              {
                                label: "Duplicate",
                                icon: <CopyIcon />,
                                onSelect: () =>
                                  onChange([
                                    ...categories.slice(0, i + 1),
                                    {
                                      ...c,
                                      key: k(),
                                      id: undefined,
                                      name: `${c.name} (copy)`,
                                    },
                                    ...categories.slice(i + 1),
                                  ]),
                              },
                              {
                                label: "Move up",
                                icon: <ArrowUpIcon />,
                                disabled: i === 0,
                                onSelect: () => move(i, -1),
                              },
                              {
                                label: "Move down",
                                icon: <ArrowDownIcon />,
                                disabled: i === categories.length - 1,
                                onSelect: () => move(i, 1),
                              },
                              "separator",
                              {
                                label: soldN
                                  ? `Can't remove · ${soldN} sold`
                                  : "Remove",
                                icon: <Trash2Icon />,
                                danger: true,
                                disabled: soldN > 0,
                                onSelect: () => remove(c),
                              },
                            ]}
                          />
                        </div>
                        {expanded ? (
                          <div className="grid gap-4 border-t border-divider px-3 py-4 md:grid-cols-6 md:px-4">
                            <FormField
                              label="Name"
                              htmlFor={`cat-${c.key}-name`}
                              required
                              error={err?.name}
                              className="md:col-span-2"
                            >
                              <Input
                                id={`cat-${c.key}-name`}
                                value={c.name}
                                onChange={(e) =>
                                  set(c.key, { name: e.target.value })
                                }
                                placeholder="Regular"
                              />
                            </FormField>
                            {!free ? (
                              <FormField
                                label="Price (VAT incl.)"
                                htmlFor={`cat-${c.key}-price`}
                                required
                                error={err?.price}
                                className="md:col-span-2"
                                helper={
                                  c.price
                                    ? `Net ${formatRWF(Math.round(c.price / 1.18))} + VAT ${formatRWF(c.price - Math.round(c.price / 1.18))}`
                                    : undefined
                                }
                              >
                                <MoneyField
                                  id={`cat-${c.key}-price`}
                                  value={c.price || null}
                                  onChange={(p) =>
                                    set(c.key, { price: p ?? 0 })
                                  }
                                  quickAmounts={priceChips}
                                />
                              </FormField>
                            ) : null}
                            <FormField
                              label="Quantity"
                              htmlFor={`cat-${c.key}-qty`}
                              required
                              error={err?.quantity}
                              className="md:col-span-2"
                              helper={
                                soldN ? `${soldN} already sold` : undefined
                              }
                            >
                              <div className="flex">
                                <Button
                                  variant="outline"
                                  size="icon"
                                  aria-label="10 fewer"
                                  className="rounded-r-none"
                                  onClick={() =>
                                    set(c.key, {
                                      quantity: Math.max(
                                        soldN || 1,
                                        c.quantity - 10,
                                      ),
                                    })
                                  }
                                >
                                  <MinusIcon />
                                </Button>
                                <Input
                                  id={`cat-${c.key}-qty`}
                                  inputMode="numeric"
                                  className="rounded-none text-center tabular-nums"
                                  value={c.quantity || ""}
                                  onChange={(e) =>
                                    set(c.key, {
                                      quantity:
                                        Number(
                                          e.target.value.replace(/\D/g, ""),
                                        ) || 0,
                                    })
                                  }
                                />
                                <Button
                                  variant="outline"
                                  size="icon"
                                  aria-label="10 more"
                                  className="rounded-l-none"
                                  onClick={() =>
                                    set(c.key, { quantity: c.quantity + 10 })
                                  }
                                >
                                  <PlusIcon />
                                </Button>
                              </div>
                            </FormField>
                            <FormField
                              label="Sales start"
                              htmlFor={`cat-${c.key}-start`}
                              required
                              className="md:col-span-2"
                            >
                              <IsoDatePicker
                                id={`cat-${c.key}-start`}
                                value={c.salesStart}
                                onChange={(d) => set(c.key, { salesStart: d })}
                              />
                            </FormField>
                            <FormField
                              label="Sales end"
                              htmlFor={`cat-${c.key}-end`}
                              required
                              error={err?.salesEnd}
                              className="md:col-span-2"
                            >
                              <IsoDatePicker
                                id={`cat-${c.key}-end`}
                                value={c.salesEnd}
                                disabled={c.salesEnd === eventDate}
                                onChange={(d) => set(c.key, { salesEnd: d })}
                              />
                            </FormField>
                            <div className="flex items-end pb-2 md:col-span-2">
                              <label className="flex items-center gap-2 text-sm">
                                <Switch
                                  checked={c.salesEnd === eventDate}
                                  onCheckedChange={(on) =>
                                    set(c.key, {
                                      salesEnd: on
                                        ? eventDate
                                        : addDays(eventDate, -7) < c.salesStart
                                          ? c.salesStart
                                          : addDays(eventDate, -7),
                                    })
                                  }
                                />
                                Until event starts
                              </label>
                            </div>
                            <FormField
                              label="Max per order"
                              htmlFor={`cat-${c.key}-max`}
                              error={err?.maxPerOrder}
                              className="md:col-span-2"
                            >
                              <Input
                                id={`cat-${c.key}-max`}
                                inputMode="numeric"
                                value={c.maxPerOrder ?? ""}
                                onChange={(e) =>
                                  set(c.key, {
                                    maxPerOrder:
                                      Number(
                                        e.target.value.replace(/\D/g, ""),
                                      ) || undefined,
                                  })
                                }
                              />
                            </FormField>
                            <FormField
                              label="Visible to"
                              htmlFor={`cat-${c.key}-vis`}
                              className="md:col-span-2"
                            >
                              <SegmentedControl
                                aria-label="Visible to"
                                value={c.inviteOnly ? "invite" : "everyone"}
                                onChange={(x) =>
                                  set(c.key, { inviteOnly: x === "invite" })
                                }
                                segments={[
                                  { value: "everyone", label: "Everyone" },
                                  { value: "invite", label: "Invite only" },
                                ]}
                              />
                            </FormField>
                            <FormField
                              label="Entry gate"
                              htmlFor={`cat-${c.key}-gate`}
                              className="md:col-span-2"
                            >
                              <SegmentedControl
                                aria-label="Entry gate"
                                value={c.gate ?? "any"}
                                onChange={(x) =>
                                  set(c.key, {
                                    gate: x === "any" ? undefined : x,
                                  })
                                }
                                segments={[
                                  { value: "any", label: "Any" },
                                  { value: "Gate 1", label: "Gate 1" },
                                  { value: "Gate 2", label: "Gate 2" },
                                ]}
                              />
                            </FormField>
                            <FormField
                              label="Perks"
                              htmlFor={`cat-${c.key}-perks`}
                              className="md:col-span-3"
                            >
                              <Input
                                id={`cat-${c.key}-perks`}
                                value={c.perks ?? ""}
                                onChange={(e) =>
                                  set(c.key, { perks: e.target.value })
                                }
                                placeholder="Lounge · 2 drinks"
                              />
                            </FormField>
                            <FormField
                              label="Description (shown on ticket)"
                              htmlFor={`cat-${c.key}-desc`}
                              aside={`${(c.description ?? "").length}/120`}
                              className="md:col-span-3"
                            >
                              <Textarea
                                id={`cat-${c.key}-desc`}
                                rows={2}
                                maxLength={120}
                                value={c.description ?? ""}
                                onChange={(e) =>
                                  set(c.key, { description: e.target.value })
                                }
                                placeholder="General admission. Doors open 20:30."
                              />
                            </FormField>
                            <div className="flex justify-between md:col-span-6">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  onChange([
                                    ...categories.slice(0, i + 1),
                                    {
                                      ...c,
                                      key: k(),
                                      id: undefined,
                                      name: `${c.name} (copy)`,
                                    },
                                    ...categories.slice(i + 1),
                                  ])
                                }
                              >
                                <CopyIcon /> Duplicate
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                disabled={soldN > 0}
                                onClick={() => remove(c)}
                              >
                                <Trash2Icon /> Remove
                              </Button>
                            </div>
                          </div>
                        ) : null}
                        {overlapInfo ? (
                          <p className="flex items-center gap-1.5 border-t border-divider bg-info-tint/40 px-4 py-2 text-xs text-ink-3">
                            <InfoIcon className="size-3.5 text-info" />{" "}
                            {overlapInfo}
                          </p>
                        ) : null}
                      </div>
                    )}
                  </SortableRow>
                );
              })}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      {v.overBy > 0 ? (
        <Banner tone="danger">
          Total tickets ({v.total.toLocaleString("en-US")}) exceed venue
          capacity ({capacity.toLocaleString("en-US")}). Reduce by{" "}
          {v.overBy.toLocaleString("en-US")} or change venue.
        </Banner>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" className="border-dashed" onClick={add}>
          <PlusIcon /> Add category
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary">
              Use template <ChevronDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {Object.keys(TEMPLATES).map((t) => (
              <DropdownMenuItem
                key={t}
                onSelect={() => {
                  const rows = TEMPLATES[t]!({
                    name: "",
                    type: "concert",
                    venue: "",
                    date: eventDate,
                    time: "",
                    endTime: "",
                    capacity,
                  }).map((r) => ({
                    ...r,
                    key: k(),
                    price: free ? 0 : r.price,
                  }));
                  onChange([...categories, ...rows]);
                  notify.info(
                    `Added ${rows.length} categor${rows.length === 1 ? "y" : "ies"} from template.`,
                  );
                }}
              >
                {t}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {removing ? (
        <ConfirmDialog
          open
          onOpenChange={() => setRemoving(undefined)}
          title="Remove category?"
          confirmLabel="Remove"
          danger
          onConfirm={() => (remove(removing), setRemoving(undefined))}
        />
      ) : null}
    </div>
  );
}

/** Live poster card: draft badge, split bar, planned vs capacity, revenue per category, profit, break-even. */
export function EventPreviewCard({
  eventId,
  draft,
}: {
  eventId: string;
  draft: Draft;
}) {
  const b = draft.basics;
  const total = draft.categories.reduce((s, c) => s + (c.quantity || 0), 0);
  const budget = Object.values(draft.budget).reduce(
    (s: number, x) => s + (x ?? 0),
    0,
  );
  const p = revenueProjection(draft.categories, budget || undefined);
  const planned = b.capacity ? total / b.capacity : 0;
  const tone =
    total > b.capacity ? "danger" : planned < 0.8 ? "warning" : "success";
  const startsAt = b.date
    ? `${b.date}T${b.time || "19:00"}:00+02:00`
    : `${today()}T19:00:00+02:00`;
  return (
    <section
      aria-label="Preview"
      className="overflow-hidden rounded-card border border-line bg-surface shadow-xs"
    >
      <div className="px-4 pt-3 pb-2 text-xs font-semibold tracking-wide text-ink-4 uppercase">
        Preview
      </div>
      <div className="px-3">
        <EventPoster
          event={{ id: eventId, name: b.name || "New event", startsAt }}
          className="rounded-[12px]"
          sizes="360px"
        >
          <Chip tone="neutral" className="absolute top-3 left-3 bg-surface/95">
            Draft
          </Chip>
          <Chip
            tone="outline"
            className="absolute right-3 bottom-3 bg-ink/70 text-white"
          >
            {EVENT_TYPE_LABEL[b.type]}
          </Chip>
        </EventPoster>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <div>
          <h3 className="text-lg font-semibold">
            {b.name || "Untitled event"}
          </h3>
          <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-4">
            <ClockIcon className="size-3.5" />
            {b.date
              ? new Date(`${b.date}T12:00:00Z`).toLocaleDateString("en-GB", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  timeZone: "UTC",
                })
              : "Date not set"}{" "}
            · {b.time || "--:--"}
            <MapPinIcon className="size-3.5" /> {b.venue || "Venue not set"}
          </p>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-[13px]">
            <span className="font-medium">Tickets</span>
            <span className="tabular-nums">
              0 / {total.toLocaleString("en-US")}
            </span>
          </div>
          <TicketSplitBar
            categories={draft.categories.map((c) => ({
              name: c.name || "Untitled",
              sold: 0,
              quantity: c.quantity || 0,
            }))}
          />
        </div>
        <div
          className={cn(
            "flex items-start gap-2 rounded-control p-3 text-sm",
            tone === "success"
              ? "bg-success-tint"
              : tone === "warning"
                ? "bg-warning-tint"
                : "bg-danger-tint",
          )}
        >
          {tone === "success" ? (
            <CheckCircle2Icon className="mt-0.5 size-4 text-success" />
          ) : (
            <TriangleAlertIcon
              className={cn(
                "mt-0.5 size-4",
                tone === "warning" ? "text-warning" : "text-danger",
              )}
            />
          )}
          <span>
            <span className="block">Tickets planned</span>
            <strong className="tabular-nums">
              {total.toLocaleString("en-US")} of{" "}
              {b.capacity.toLocaleString("en-US")}
            </strong>
            <span className="block text-xs text-ink-3">
              {tone === "success"
                ? "Matches venue capacity"
                : tone === "warning"
                  ? `${formatPercent(planned)} of capacity — room for more`
                  : "More than the venue holds"}
            </span>
          </span>
        </div>
        {!draft.free ? (
          <>
            <div>
              <h4 className="mb-1.5 text-[13px] font-semibold">
                Revenue (by category)
              </h4>
              <ul className="flex flex-col gap-1 text-[13px]">
                {draft.categories.map((c, i) => (
                  <li
                    key={c.key}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 tabular-nums"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: categoryColor(i) }}
                      />
                      {c.name || "Untitled"}
                    </span>
                    <span className="text-ink-4">
                      {c.quantity} × {formatRWF(c.price)}
                    </span>
                    <span className="w-24 text-right">
                      {formatRWF(c.price * c.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-1 border-t border-divider pt-2 text-sm">
              <div className="flex justify-between font-semibold">
                <span>If sold out</span>
                <span className="tabular-nums">{formatRWF(p.full, true)}</span>
              </div>
              <div className="flex justify-between text-ink-3">
                <span>Budget</span>
                <span className="tabular-nums">
                  {budget ? formatRWF(budget) : "Set in next step"}
                </span>
              </div>
              {p.profit !== undefined ? (
                <div
                  className={cn(
                    "flex justify-between font-semibold",
                    p.profit >= 0 ? "text-success" : "text-danger",
                  )}
                >
                  <span>Potential profit</span>
                  <span className="tabular-nums">
                    {formatSignedRWF(p.profit)}
                  </span>
                </div>
              ) : null}
            </div>
            {p.breakEven !== undefined ? (
              <p className="rounded-control bg-subtle px-3 py-2 text-center text-xs text-ink-3">
                {p.breakEven > 1
                  ? "Doesn't break even even if sold out"
                  : `Break-even at ~${formatPercent(p.breakEven)} sold`}
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-ink-4">
            Free event: no ticket revenue. Costs come from the budget.
          </p>
        )}
      </div>
    </section>
  );
}

const emptyBasics = (): BasicsInput => ({
  name: "",
  type: "concert",
  venue: "",
  date: addDays(today(), 30),
  time: "19:00",
  endTime: "23:00",
  capacity: 500,
  description: "",
});
function fromDetail(d: EventDetail): Draft {
  const e = d.event;
  return {
    basics: {
      name: e.name,
      type: e.type,
      venue: e.venue,
      date: e.startsAt.slice(0, 10),
      time: eventTime(e.startsAt),
      endTime: eventTime(e.endsAt),
      capacity: e.capacity,
      description: e.description,
    },
    categories: d.ticketTypes.map((t) => ({
      key: k(),
      id: t.id,
      name: t.name,
      price: t.price,
      quantity: t.quantity,
      salesStart: t.salesStart,
      salesEnd: t.salesEnd,
      perks: t.perks,
      description: t.description,
      maxPerOrder: t.maxPerOrder,
      inviteOnly: t.inviteOnly,
      gate: t.gate,
    })),
    free: d.ticketTypes.length > 0 && d.ticketTypes.every((t) => t.price === 0),
    checkout: e.checkout ?? {
      collectPhone: true,
      refundsUntilHours: 48,
      comps: 30,
      showRemaining: false,
    },
    budget: Object.fromEntries(d.budget.map((b) => [b.category, b.budgeted])),
  };
}

/** /events/new and /events/[slug]/setup/[step]: loads the draft, then the wizard. */
export function EventSetupRoute({
  slug,
  step,
}: {
  slug?: string;
  step: SetupStep;
}) {
  const known = SETUP_STEPS.some((x) => x.id === step);
  const detail = useQuery(
    () => (slug ? eventsApi.getEvent(slug) : Promise.resolve(undefined)),
    [slug],
  );
  if (slug && detail.error && !detail.data)
    return (
      <ErrorState
        title="We couldn't open this draft."
        description={errorText(detail.error)}
        onRetry={detail.retry}
      />
    );
  if (slug && !detail.data)
    return (
      <div
        className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)_340px]"
        aria-busy="true"
      >
        <Skeleton className="h-80 rounded-card" />
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-card" />
          ))}
        </div>
        <Skeleton className="h-[480px] rounded-card max-lg:hidden" />
      </div>
    );
  return (
    <EventSetup
      key={slug ?? "new"}
      detail={detail.data}
      step={slug && known ? step : "basics"}
    />
  );
}

function EventSetup({
  detail,
  step,
}: {
  detail?: EventDetail;
  step: SetupStep;
}) {
  const router = useRouter();
  const online = useOnline();
  const canDelete = useCan("events", "delete", { department: "events" });
  const [draft, setDraft] = useState<Draft>(() =>
    detail
      ? fromDetail(detail)
      : {
          basics: emptyBasics(),
          categories: [],
          free: false,
          checkout: {
            collectPhone: true,
            refundsUntilHours: 48,
            comps: 30,
            showRemaining: false,
          },
          budget: {},
        },
  );
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [preview, setPreview] = useState(false);
  const venues = useQuery(() => eventsApi.listVenues(), []);
  const prices = useQuery(
    () => eventsApi.pricesFor(draft.basics.type),
    [draft.basics.type],
  );
  const slug = detail?.event.slug;
  const status = detail?.event.status ?? "planning";
  const i = SETUP_STEPS.findIndex((s) => s.id === step);
  const b = draft.basics;
  const sold = Object.fromEntries(
    (detail?.summary.byType ?? []).map((x) => [x.ticketType.id, x.sold]),
  );

  // Autosave the step being edited once a draft exists (resumable from Events › Planning).
  const saveState = useAutosave(
    useMemo(() => JSON.stringify(draft), [draft]),
    async () => {
      if (!slug) return;
      if (step === "basics" && b.name.trim().length >= 3)
        await eventsApi.saveEventSetup(slug, { basics: b });
      if (
        step === "tickets" &&
        validateCategories(draft.categories, b.capacity, b.date, draft.free).ok
      )
        await eventsApi.saveEventSetup(slug, {
          categories: draft.categories,
          free: draft.free,
          checkout: draft.checkout,
        });
      if (step === "budget")
        await eventsApi.saveEventSetup(slug, { budget: draft.budget });
    },
    1200,
  );

  const basicsErrors = {
    name:
      b.name.trim().length < 3
        ? "Give the event a name of at least 3 letters."
        : undefined,
    venue: !b.venue.trim() ? "Pick or type the venue." : undefined,
    date: !b.date
      ? "Pick the date."
      : !slug && b.date < today()
        ? "Pick today or a later date."
        : undefined,
    endTime: b.endTime <= b.time ? "End after the start time." : undefined,
    capacity: !(b.capacity > 0) ? "Enter the venue capacity." : undefined,
  };
  const basicsOk = !Object.values(basicsErrors).some(Boolean);
  const cat = validateCategories(
    draft.categories,
    b.capacity,
    b.date,
    draft.free,
  );
  const ticketsOk = cat.ok;
  const stepOk = [basicsOk, ticketsOk, true, true, basicsOk && ticketsOk];
  const furthest = !slug ? 0 : !ticketsOk ? 1 : 4;

  const go = (to: number) =>
    router.push(`/events/${slug}/setup/${SETUP_STEPS[to]!.id}`);
  const saveStep = async () => {
    if (step === "basics") {
      if (!slug) return eventsApi.createEventDraft(b);
      return eventsApi.saveEventSetup(slug, { basics: b });
    }
    if (step === "tickets")
      return eventsApi.saveEventSetup(slug!, {
        categories: draft.categories,
        free: draft.free,
        checkout: draft.checkout,
      });
    if (step === "budget")
      return eventsApi.saveEventSetup(slug!, { budget: draft.budget });
    return undefined;
  };
  const next = async () => {
    setTried(true);
    if (!stepOk[i]) return;
    setBusy(true);
    try {
      const r = await saveStep();
      if (step === "review") {
        if (status === "planning") {
          await eventsApi.publishEvent(slug!);
          notify.success(
            `${b.name} is on sale.`,
            "Share the box office or MoMo link to start selling.",
          );
        } else notify.success("Changes saved.");
        router.push(`/events/${slug}`);
        return;
      }
      if (!slug && r && "slug" in r)
        router.push(`/events/${r.slug}/setup/tickets`);
      else go(i + 1);
      setTried(false);
    } catch (e) {
      notify.error(
        step === "review"
          ? "Couldn't publish the event."
          : "Couldn't save this step.",
        { description: errorText(e) },
      );
    } finally {
      setBusy(false);
    }
  };
  const saveExit = async () => {
    setBusy(true);
    try {
      const r = await saveStep();
      notify.success("Draft saved.");
      router.push(
        slug || (r && "slug" in r)
          ? "/events/list?status=planning"
          : "/events/list",
      );
    } catch (e) {
      notify.error("Draft not saved — check your connection.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  const discard = async () => {
    setDiscarding(false);
    try {
      const snap = await eventsApi.discardEvent(slug!);
      toastUndo("Draft discarded", () =>
        eventsApi
          .restoreEvent(snap)
          .then(() => router.push(`/events/${snap.event.slug}/setup/${step}`)),
      );
      router.push("/events/list?status=planning");
    } catch (e) {
      notify.error("Couldn't discard the draft.", {
        description: errorText(e),
      });
    }
  };
  // Enter continues (not inside textareas or menus).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        e.key !== "Enter" ||
        e.shiftKey ||
        t.tagName === "TEXTAREA" ||
        t.closest("[role=menu],[role=dialog],button")
      )
        return;
      e.preventDefault();
      void next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const setB = (p: Partial<BasicsInput>) =>
    setDraft((d) => ({ ...d, basics: { ...d.basics, ...p } }));
  const budgetTotal = Object.values(draft.budget).reduce(
    (s: number, x) => s + (x ?? 0),
    0,
  );
  const proj = revenueProjection(draft.categories, budgetTotal || undefined);
  const nextLabel =
    step === "review"
      ? status === "planning"
        ? "Publish & start selling"
        : "Save changes"
      : `Continue to ${SETUP_STEPS[i + 1]!.label.toLowerCase()}`;

  const content: Record<SetupStep, ReactNode> = {
    basics: (
      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          label="Event name"
          htmlFor="ev-name"
          required
          error={tried ? basicsErrors.name : undefined}
          className="md:col-span-2"
        >
          <Input
            id="ev-name"
            autoFocus
            value={b.name}
            onChange={(e) => setB({ name: e.target.value })}
            placeholder="Kwita Izina After-Party"
          />
        </FormField>
        <FormField label="Type" htmlFor="ev-type">
          <select
            id="ev-type"
            value={b.type}
            onChange={(e) => setB({ type: e.target.value as Event["type"] })}
            className="h-10 rounded-control border border-line bg-surface px-3 text-sm"
          >
            {Object.entries(EVENT_TYPE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          label="Venue"
          htmlFor="ev-venue"
          required
          error={tried ? basicsErrors.venue : undefined}
          helper="Pick a known venue to fill its capacity."
        >
          <Input
            id="ev-venue"
            list="ev-venues"
            value={b.venue}
            onChange={(e) => {
              const v = venues.data?.find((x) => x.name === e.target.value);
              setB({
                venue: e.target.value,
                ...(v && { capacity: v.capacity }),
              });
            }}
            placeholder="BK Arena"
          />
          <datalist id="ev-venues">
            {(venues.data ?? []).map((v) => (
              <option
                key={v.name}
                value={v.name}
              >{`${v.capacity} capacity`}</option>
            ))}
          </datalist>
        </FormField>
        <FormField
          label="Date"
          htmlFor="ev-date"
          required
          error={tried ? basicsErrors.date : undefined}
        >
          <IsoDatePicker
            id="ev-date"
            value={b.date}
            onChange={(date) => setB({ date })}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Starts" htmlFor="ev-time" required>
            <Input
              id="ev-time"
              type="time"
              value={b.time}
              onChange={(e) => setB({ time: e.target.value })}
            />
          </FormField>
          <FormField
            label="Ends"
            htmlFor="ev-end"
            required
            error={tried ? basicsErrors.endTime : undefined}
          >
            <Input
              id="ev-end"
              type="time"
              value={b.endTime}
              onChange={(e) => setB({ endTime: e.target.value })}
            />
          </FormField>
        </div>
        <FormField
          label="Venue capacity"
          htmlFor="ev-cap"
          required
          error={tried ? basicsErrors.capacity : undefined}
          helper="Doors open one hour before the start."
        >
          <Input
            id="ev-cap"
            inputMode="numeric"
            value={b.capacity || ""}
            onChange={(e) =>
              setB({ capacity: Number(e.target.value.replace(/\D/g, "")) || 0 })
            }
          />
        </FormField>
        <FormField
          label="Description"
          htmlFor="ev-desc"
          aside={`${(b.description ?? "").length}/300`}
          className="md:col-span-2"
        >
          <Textarea
            id="ev-desc"
            maxLength={300}
            value={b.description ?? ""}
            onChange={(e) => setB({ description: e.target.value })}
            placeholder="Live music, food and the Kwita Izina celebrations after the naming ceremony."
          />
        </FormField>
      </div>
    ),
    tickets: (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-4">
            Add each type of ticket you will sell. Prices include 18% VAT.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              Free event{" "}
              <Switch
                checked={draft.free}
                onCheckedChange={(free) =>
                  setDraft((d) => ({
                    ...d,
                    free,
                    categories: free
                      ? d.categories.map((c) => ({ ...c, price: 0 }))
                      : d.categories,
                  }))
                }
              />
            </label>
            <span className="flex items-center gap-1.5">
              Venue capacity
              <Chip tone="neutral">
                {b.venue || "Venue"} · {b.capacity.toLocaleString("en-US")}
              </Chip>
              <Link
                href={`/events/${slug}/setup/basics`}
                className="font-medium text-brand-ink hover:underline"
              >
                Change
              </Link>
            </span>
          </div>
        </div>
        <TicketCategoryEditor
          categories={draft.categories}
          onChange={(categories) => setDraft((d) => ({ ...d, categories }))}
          capacity={b.capacity}
          eventDate={b.date}
          free={draft.free}
          priceChips={prices.data ?? [10_000, 15_000, 20_000]}
          sold={sold}
          showErrors={tried}
        />
        <div>
          <h3 className="mb-1 text-sm font-semibold">Checkout options</h3>
          <div className="divide-y divide-divider">
            <ToggleRow
              id="co-phone"
              label="Collect buyer phone"
              description="Required for SMS tickets."
              checked={draft.checkout.collectPhone}
              onCheckedChange={(v) =>
                setDraft((d) => ({
                  ...d,
                  checkout: { ...d.checkout, collectPhone: v },
                }))
              }
            />
            <ToggleRow
              id="co-refund"
              label="Allow refunds until 48 h before the event"
              checked={draft.checkout.refundsUntilHours !== undefined}
              onCheckedChange={(v) =>
                setDraft((d) => ({
                  ...d,
                  checkout: {
                    ...d.checkout,
                    refundsUntilHours: v ? 48 : undefined,
                  },
                }))
              }
            />
            <div className="flex items-center justify-between gap-4">
              <ToggleRow
                id="co-comps"
                label="Complimentary tickets"
                description="Need a reason; counted as sold, not revenue."
                checked={draft.checkout.comps !== undefined}
                onCheckedChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    checkout: { ...d.checkout, comps: v ? 30 : undefined },
                  }))
                }
              />
              {draft.checkout.comps !== undefined ? (
                <label className="flex items-center gap-2 text-sm">
                  Max
                  <Input
                    aria-label="Maximum complimentary tickets"
                    inputMode="numeric"
                    className="w-20"
                    value={draft.checkout.comps}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        checkout: {
                          ...d.checkout,
                          comps: Number(e.target.value.replace(/\D/g, "")) || 0,
                        },
                      }))
                    }
                  />
                </label>
              ) : null}
            </div>
            <ToggleRow
              id="co-left"
              label="Show remaining count to buyers"
              checked={draft.checkout.showRemaining}
              onCheckedChange={(v) =>
                setDraft((d) => ({
                  ...d,
                  checkout: { ...d.checkout, showRemaining: v },
                }))
              }
            />
          </div>
        </div>
      </div>
    ),
    budget: (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-4">
          Planned spend per category, before VAT. Actual costs come from
          supplier bills linked to the event.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {CATS.map((c) => (
            <FormField key={c} label={BUDGET_LABEL[c]} htmlFor={`bud-${c}`}>
              <MoneyField
                id={`bud-${c}`}
                value={draft.budget[c] ?? null}
                onChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    budget: { ...d.budget, [c]: v ?? 0 },
                  }))
                }
              />
            </FormField>
          ))}
        </div>
        <div className="rounded-card bg-subtle p-4 text-sm">
          <div className="flex justify-between font-semibold">
            <span>Total budget</span>
            <span className="tabular-nums">{formatRWF(budgetTotal, true)}</span>
          </div>
          {!draft.free ? (
            <div
              className={cn(
                "mt-1 flex justify-between",
                (proj.profit ?? 0) >= 0 ? "text-success" : "text-danger",
              )}
            >
              <span>Profit if sold out</span>
              <span className="tabular-nums">
                {formatSignedRWF(proj.profit ?? proj.full)}
              </span>
            </div>
          ) : null}
        </div>
        {proj.profit !== undefined && proj.profit < 0 ? (
          <Callout tone="warning">
            This plan loses money even if every ticket sells. Raise prices, add
            sponsors or cut costs before publishing.
          </Callout>
        ) : null}
      </div>
    ),
    documents: <DocumentsStep slug={slug} detail={detail} />,
    review: (
      <div className="flex flex-col gap-4">
        <ReadinessChecklist
          title="Ready to publish?"
          checks={[
            {
              id: "basics",
              state: basicsOk ? "ok" : "fail",
              label: `${b.name || "Name"} · ${b.venue || "venue"} · ${b.date}`,
              fix: basicsOk
                ? undefined
                : { label: "Fix basics", href: `/events/${slug}/setup/basics` },
            },
            {
              id: "tickets",
              state: ticketsOk ? "ok" : "fail",
              label: draft.free
                ? "Free event"
                : `${draft.categories.length} ticket categories · ${cat.total.toLocaleString("en-US")} of ${b.capacity.toLocaleString("en-US")} capacity`,
              fix: ticketsOk
                ? undefined
                : {
                    label: "Fix tickets",
                    href: `/events/${slug}/setup/tickets`,
                  },
            },
            {
              id: "budget",
              state: budgetTotal ? "ok" : "warn",
              label: budgetTotal
                ? `Budget ${formatRWF(budgetTotal, true)}`
                : "No budget yet — costs won't be tracked against a plan",
              fix: budgetTotal
                ? undefined
                : { label: "Add budget", href: `/events/${slug}/setup/budget` },
            },
            {
              id: "profit",
              state:
                proj.profit === undefined || proj.profit >= 0 ? "ok" : "warn",
              label:
                proj.profit === undefined
                  ? "Profit unknown until the budget is set"
                  : proj.profit >= 0
                    ? `Profit if sold out ${formatSignedRWF(proj.profit)} · break-even ~${formatPercent(proj.breakEven ?? 0)}`
                    : `Loses ${formatRWF(-proj.profit, true)} even if sold out`,
            },
            {
              id: "docs",
              state: (detail?.documents.length ?? 0) > 1 ? "ok" : "warn",
              label: `${detail?.documents.length ?? 0} documents attached`,
              fix: { label: "Upload", href: `/events/${slug}/setup/documents` },
            },
          ]}
        />
        {status === "planning" ? (
          <Callout tone="info">
            Publishing puts tickets on sale at the box office and on the MoMo
            payment link right away.
          </Callout>
        ) : null}
      </div>
    ),
  };

  return (
    <div className="flex flex-col gap-5 pb-24 md:gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <Link
            href={slug ? `/events/${slug}` : "/events/list"}
            className="mb-1 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" />{" "}
            {slug && status !== "planning" ? "Back to event" : "Back to events"}
          </Link>
          <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
            {status === "planning"
              ? slug
                ? b.name || "Create an event"
                : "Create an event"
              : `Edit ${b.name}`}
          </h1>
          <p className="mt-1 text-sm text-ink-4">
            {status === "planning"
              ? "About 5 minutes. Your draft saves automatically."
              : "Changes apply as soon as you save them."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {slug ? <DraftStatus state={saveState} /> : null}
          {slug && status === "planning" && canDelete ? (
            <Button variant="destructive" onClick={() => setDiscarding(true)}>
              <Trash2Icon /> Discard draft
            </Button>
          ) : null}
        </div>
      </div>
      {!online ? (
        <Banner tone="warning">
          You&apos;re offline. Changes are kept on this device and will sync.
        </Banner>
      ) : null}
      {/* Phone/tablet: compact stepper. */}
      <div className="lg:hidden">
        <div className="mb-1.5 flex justify-between text-[13px] font-medium">
          <span>
            Step {i + 1} of 5 · {SETUP_STEPS[i]!.label}
          </span>
        </div>
        <div className="flex gap-1" aria-hidden>
          {SETUP_STEPS.map((s, n) => (
            <span
              key={s.id}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                n <= i ? "bg-brand" : "bg-sunken",
              )}
            />
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[230px_minmax(0,1fr)_340px]">
        <nav
          aria-label="Setup steps"
          className="flex flex-col gap-4 max-lg:hidden"
        >
          <div className="rounded-card border border-line bg-surface p-3 shadow-xs">
            <p className="px-1 text-xs font-semibold tracking-wide text-ink-4 uppercase">
              Step {i + 1} of 5
            </p>
            <div className="mt-2 mb-3 flex gap-1 px-1" aria-hidden>
              {SETUP_STEPS.map((s, n) => (
                <span
                  key={s.id}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    n <= i ? "bg-brand" : "bg-sunken",
                  )}
                />
              ))}
            </div>
            <ol className="flex flex-col">
              {SETUP_STEPS.map((s, n) => {
                const reachable =
                  n <= Math.max(furthest, i) && Boolean(slug || n === 0);
                const doneStep = n < i || (slug && n < furthest && n !== i);
                const body = (
                  <span
                    className={cn(
                      "flex items-start gap-3 rounded-control p-2",
                      n === i && "bg-brand-tint",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                        doneStep
                          ? "border-success bg-success text-white"
                          : n === i
                            ? "border-brand bg-brand text-white"
                            : "border-line bg-surface text-ink-4",
                      )}
                    >
                      {doneStep ? (
                        <CheckCircle2Icon className="size-4" />
                      ) : (
                        n + 1
                      )}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          "block text-sm",
                          n === i
                            ? "font-semibold text-ink"
                            : "font-medium text-ink-2",
                        )}
                      >
                        {s.label}
                      </span>
                      <span className="block truncate text-xs text-ink-4">
                        {n === 0 && slug && n !== i
                          ? `${b.name} · ${fmtDay(b.date)}`
                          : s.hint}
                      </span>
                    </span>
                  </span>
                );
                return (
                  <li key={s.id}>
                    {reachable && n !== i ? (
                      <Link
                        href={`/events/${slug}/setup/${s.id}`}
                        aria-label={`${s.label} step`}
                      >
                        {body}
                      </Link>
                    ) : n === i ? (
                      <span aria-current="step">{body}</span>
                    ) : (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            tabIndex={0}
                            aria-disabled
                            className="block opacity-70"
                          >
                            {body}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          Finish {SETUP_STEPS[Math.max(0, furthest)]!.label}{" "}
                          first
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          <Panel title="Tip" icon={<LightbulbIcon />}>
            <p className="text-sm text-ink-3">
              Early Bird tickets sell about 3× faster in the first week. End
              them before the regular price starts.
            </p>
            <Link
              href="/events/list?status=completed"
              className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
            >
              See past events <ArrowRightIcon className="size-3.5" />
            </Link>
          </Panel>
        </nav>
        <section
          className="min-w-0 rounded-card border border-line bg-surface p-4 shadow-xs md:p-6"
          aria-labelledby="step-title"
        >
          <h2 id="step-title" className="mb-4 text-lg font-semibold">
            {step === "tickets"
              ? "Ticket categories"
              : step === "basics"
                ? "Event basics"
                : step === "budget"
                  ? "Budget"
                  : step === "documents"
                    ? "Documents"
                    : "Review"}
          </h2>
          {content[step]}
        </section>
        <aside className="max-xl:hidden xl:sticky xl:top-24 xl:self-start">
          <EventPreviewCard
            eventId={detail?.event.id ?? "draft"}
            draft={draft}
          />
        </aside>
      </div>
      <StickyFooterBar>
        <Button
          variant="ghost"
          className="max-md:hidden"
          onClick={() => setLeaving(true)}
        >
          Cancel
        </Button>
        <span className="mr-auto text-[13px] text-ink-4 max-lg:hidden">
          Press{" "}
          <kbd className="rounded border border-line px-1 font-sans text-xs">
            Enter ↵
          </kbd>{" "}
          to continue
        </span>
        <Button
          variant="outline"
          className="xl:hidden"
          onClick={() => setPreview(true)}
        >
          <EyeIcon /> <span className="max-sm:hidden">Preview · </span>
          {formatCompactRWF(proj.full)}
        </Button>
        {i > 0 ? (
          <Button variant="outline" onClick={() => go(i - 1)}>
            <ArrowLeftIcon /> <span className="max-sm:sr-only">Back</span>
          </Button>
        ) : null}
        <Button
          variant="outline"
          className="max-md:hidden"
          loading={busy && step !== "review"}
          onClick={saveExit}
        >
          Save & exit
        </Button>
        <Button loading={busy} onClick={next} disabled={tried && !stepOk[i]}>
          {nextLabel} <ArrowRightIcon />
        </Button>
      </StickyFooterBar>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave setup?"
        description={
          slug
            ? "Your draft is saved; you can resume from Events › Planning."
            : "Nothing is saved until you continue from Basics."
        }
        confirmLabel="Leave"
        onConfirm={() =>
          router.push(slug ? "/events/list?status=planning" : "/events/list")
        }
      />
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        danger
        title={`Discard draft '${b.name}'?`}
        description="This deletes all 5 steps."
        confirmLabel="Discard draft"
        onConfirm={() => void discard()}
      />
      <Modal open={preview} onOpenChange={setPreview} title="Preview">
        <EventPreviewCard eventId={detail?.event.id ?? "draft"} draft={draft} />
      </Modal>
    </div>
  );
}

function DocumentsStep({
  slug,
  detail,
}: {
  slug?: string;
  detail?: EventDetail;
}) {
  const docs = detail?.documents ?? [];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-4">
        Venue agreement, permits from the City of Kigali, supplier quotes.
        Optional now; the close checklist asks for receipts later.
      </p>
      <UploadDropzone
        accept="application/pdf,image/*,.docx"
        hint="PDF, JPG, PNG or DOCX, up to 10 MB each"
        onFiles={(files) => {
          for (const f of files)
            void eventsApi.addEventDocument(slug!, f.name, f.size, f).then(
              () => notify.success(`${f.name} uploaded`),
              (e) =>
                notify.error(`Couldn't upload ${f.name}.`, {
                  description: errorText(e),
                }),
            );
        }}
        onReject={(f, why) => notify.error(`${f.name}: ${why}.`)}
      />
      {docs.length ? (
        <ul className="divide-y divide-divider rounded-card border border-line">
          {docs.map((d) => (
            <li
              key={d.id}
              className="flex items-center gap-3 px-3 py-2 text-sm"
            >
              <CheckCircle2Icon className="size-4 text-success" />
              <span className="min-w-0 flex-1 truncate">{d.name}</span>
              <span className="text-xs text-ink-4">
                {(d.sizeBytes / 1_000_000).toFixed(1)} MB
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
