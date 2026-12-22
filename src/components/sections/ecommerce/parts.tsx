"use client";

import {
  AlertTriangleIcon,
  AppleIcon,
  BackpackIcon,
  BananaIcon,
  BatteryChargingIcon,
  BedIcon,
  CableIcon,
  CheckCircle2Icon,
  CheckIcon,
  CircleDashedIcon,
  CitrusIcon,
  ClockIcon,
  CoffeeIcon,
  CookingPotIcon,
  CpuIcon,
  CupSodaIcon,
  DropletIcon,
  FlameIcon,
  FootprintsIcon,
  GemIcon,
  GlassWaterIcon,
  HandIcon,
  HeadphonesIcon,
  LampIcon,
  LaptopIcon,
  LeafIcon,
  MilkIcon,
  MouseIcon,
  NutIcon,
  PackageCheckIcon,
  PackageIcon,
  PlugZapIcon,
  RotateCcwIcon,
  ShirtIcon,
  ShoppingBagIcon,
  ShoppingBasketIcon,
  SmartphoneIcon,
  SparklesIcon,
  SpeakerIcon,
  SprayCanIcon,
  TruckIcon,
  UtensilsIcon,
  WatchIcon,
  WheatIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";
import { createElement, type ReactNode } from "react";
import { Chip } from "@/components/ui/chip";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ORDER_STEPS, stockState } from "@/data/selectors/ecommerce";
import type { Order, Product, PurchaseOrder, Return } from "@/domain/ecommerce";
import { formatPercent } from "@/lib/format";
import type { StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";

export const CATEGORY_LABEL: Record<Product["category"], string> = {
  electronics: "Electronics",
  "home-kitchen": "Home & kitchen",
  beauty: "Beauty",
  fashion: "Fashion",
  groceries: "Groceries",
};
const CATEGORY_LOOK: Record<
  Product["category"],
  { icon: LucideIcon; tint: string; ink: string }
> = {
  electronics: {
    icon: CpuIcon,
    tint: "from-[#e8eef8] to-[#f6f8fc]",
    ink: "text-[#3b5b8f]",
  },
  "home-kitchen": {
    icon: CookingPotIcon,
    tint: "from-[#fbe9dc] to-[#fdf6f0]",
    ink: "text-[#b4541a]",
  },
  beauty: {
    icon: SparklesIcon,
    tint: "from-[#f8e6ea] to-[#fdf5f6]",
    ink: "text-[#a8405b]",
  },
  fashion: {
    icon: ShirtIcon,
    tint: "from-[#ece8f5] to-[#f8f6fb]",
    ink: "text-[#5b4b8a]",
  },
  groceries: {
    icon: AppleIcon,
    tint: "from-[#e3f1e4] to-[#f5faf5]",
    ink: "text-[#3c7a45]",
  },
};
/** Keyword → icon so placeholder product art still reads as the product. */
const KEYWORDS: [RegExp, LucideIcon][] = [
  [/earbud|earphone|headphone/i, HeadphonesIcon],
  [/charger|socket/i, PlugZapIcon],
  [/cable/i, CableIcon],
  [/power bank/i, BatteryChargingIcon],
  [/speaker/i, SpeakerIcon],
  [/watch/i, WatchIcon],
  [/laptop/i, LaptopIcon],
  [/mouse/i, MouseIcon],
  [/phone case/i, SmartphoneIcon],
  [/lamp|ring light/i, LampIcon],
  [/bottle|flask|thermos/i, GlassWaterIcon],
  [/pan|pot/i, CookingPotIcon],
  [/mug|kettle|coffee/i, CoffeeIcon],
  [/knife/i, UtensilsIcon],
  [/container/i, PackageIcon],
  [/towel|bedsheet/i, BedIcon],
  [/basket/i, ShoppingBasketIcon],
  [/perfume|sunscreen/i, SprayCanIcon],
  [/nail/i, HandIcon],
  [/cream|lotion|gel|oil|soap|shampoo|wash|balm/i, DropletIcon],
  [/tote|bag/i, ShoppingBagIcon],
  [/backpack/i, BackpackIcon],
  [/sandal|sneaker/i, FootprintsIcon],
  [/earring|bracelet/i, GemIcon],
  [/shirt|dress|jacket|scarf|cap/i, ShirtIcon],
  [/tea/i, LeafIcon],
  [/chili/i, FlameIcon],
  [/nut|peanut/i, NutIcon],
  [/pineapple/i, CitrusIcon],
  [/banana/i, BananaIcon],
  [/flour|porridge/i, WheatIcon],
  [/juice/i, CupSodaIcon],
  [/honey/i, MilkIcon],
];
const iconFor = (p: Pick<Product, "name" | "category">) =>
  KEYWORDS.find(([re]) => re.test(p.name))?.[1] ??
  CATEGORY_LOOK[p.category].icon;

/**
 * Product art. The stock product photos are placeholders, so this draws a category-tinted
 * tile with an icon for the product; swap for StockImage once real photos exist.
 * shortcut: icon tiles instead of photos, replace when the catalogue has real images.
 */
export function ProductThumb({
  product,
  size = "sm",
  className,
}: {
  product: Pick<Product, "name" | "category">;
  size?: "xs" | "sm" | "md" | "lg" | "fill";
  className?: string;
}) {
  const look = CATEGORY_LOOK[product.category];
  return (
    <span
      role="img"
      aria-label={product.name}
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden bg-gradient-to-br ring-1 ring-black/5 ring-inset",
        look.tint,
        size === "xs" && "size-8 rounded-[8px] [&_svg]:size-4",
        size === "sm" && "size-10 rounded-[10px] [&_svg]:size-5",
        size === "md" && "size-14 rounded-[12px] [&_svg]:size-7",
        size === "lg" && "size-20 rounded-[14px] [&_svg]:size-9",
        size === "fill" && "aspect-square w-full [&_svg]:size-[34%]",
        className,
      )}
    >
      {size === "fill" ? (
        <span
          aria-hidden
          className="absolute bottom-[14%] h-[6%] w-[46%] rounded-[50%] bg-black/[0.06] blur-[6px]"
        />
      ) : null}
      {createElement(iconFor(product), {
        className: cn("relative", look.ink),
        strokeWidth: size === "fill" ? 1.25 : 1.75,
      })}
    </span>
  );
}

const ORDER_STATUS: Record<
  Order["status"],
  { label: string; tone: StatusTone; icon: LucideIcon }
> = {
  draft: { label: "Draft", tone: "neutral", icon: CircleDashedIcon },
  pending: { label: "Pending", tone: "warning", icon: ClockIcon },
  confirmed: { label: "Confirmed", tone: "info", icon: CheckIcon },
  processing: { label: "Packed", tone: "info", icon: PackageIcon },
  dispatched: { label: "Dispatched", tone: "brand", icon: TruckIcon },
  delivered: { label: "Delivered", tone: "success", icon: PackageCheckIcon },
  cancelled: { label: "Cancelled", tone: "neutral", icon: XCircleIcon },
  returned: { label: "Returned", tone: "neutral", icon: RotateCcwIcon },
};
export const orderStatusLabel = (s: Order["status"]) => ORDER_STATUS[s].label;
export function OrderStatusChip({ status }: { status: Order["status"] }) {
  const s = ORDER_STATUS[status];
  return (
    <Chip tone={s.tone} className="whitespace-nowrap [&_svg]:size-3">
      <s.icon aria-hidden />
      {s.label}
    </Chip>
  );
}

export const METHOD_SHORT: Record<Order["paymentMethod"], string> = {
  momo: "MoMo",
  airtel: "Airtel",
  card: "Card",
  bank: "Bank",
  cash: "Cash",
  cod: "COD",
  invoice: "Invoice",
};
/** "MoMo · Paid" on one line with an icon, so status never relies on colour. */
export function PaymentChip({
  order,
}: {
  order: Pick<Order, "paymentMethod" | "paymentStatus">;
}) {
  const m = METHOD_SHORT[order.paymentMethod];
  const s = order.paymentStatus;
  const tone: StatusTone =
    s === "paid"
      ? "success"
      : s === "unpaid"
        ? order.paymentMethod === "cod" || order.paymentMethod === "invoice"
          ? "warning"
          : "danger"
        : "neutral";
  const word =
    s === "paid"
      ? "Paid"
      : s === "unpaid"
        ? "Unpaid"
        : s === "refunded"
          ? "Refunded"
          : "Part refunded";
  return (
    <Chip tone={tone} className="whitespace-nowrap [&_svg]:size-3">
      {s === "paid" ? (
        <CheckCircle2Icon aria-hidden />
      ) : s === "unpaid" ? (
        <ClockIcon aria-hidden />
      ) : (
        <RotateCcwIcon aria-hidden />
      )}
      {m} · {word}
    </Chip>
  );
}

/** Confirmed · Packed · Dispatched · Delivered as dots, each with a tooltip, read out as one step. */
export function OrderProgressDots({
  step,
  late,
  status,
}: {
  step: number;
  late?: boolean;
  status: Order["status"];
}) {
  const stopped = status === "cancelled" || status === "returned";
  const label = stopped
    ? ORDER_STATUS[status].label
    : step === 0
      ? "Not confirmed yet"
      : `Step ${step} of 4: ${ORDER_STEPS[step - 1]}${late ? " (running late)" : ""}`;
  return (
    <span role="img" aria-label={label} className="inline-flex items-center">
      {ORDER_STEPS.map((name, i) => {
        const done = !stopped && i < step;
        const current = !stopped && i === step - 1;
        return (
          <Tooltip key={name}>
            <TooltipTrigger asChild>
              <span className="flex items-center" aria-hidden>
                {i > 0 ? (
                  <span
                    className={cn("h-0.5 w-3", done ? "bg-brand" : "bg-line")}
                  />
                ) : null}
                <span
                  className={cn(
                    "grid size-3.5 place-items-center rounded-full border-[1.5px]",
                    done
                      ? "border-brand bg-brand"
                      : "border-line-strong bg-surface",
                    current && late && "border-warning bg-warning-fill",
                    current && !late && step < 4 && "ring-3 ring-brand-ring",
                  )}
                >
                  {done && !(current && late) ? (
                    <CheckIcon
                      className="size-2.5 text-white"
                      strokeWidth={4}
                    />
                  ) : null}
                </span>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {name}
              {done ? " ✓" : ""}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </span>
  );
}

/** "48 in stock" · "3 left" · "Out of stock": dot + words; amber below reorder, red only at 0. */
export function StockChip({
  available,
  reorderAt,
  className,
}: {
  available: number;
  reorderAt: number;
  className?: string;
}) {
  const s = stockState(available, reorderAt);
  return (
    <Chip
      tone={s === "out" ? "danger" : s === "low" ? "warning" : "success"}
      dot
      className={cn("whitespace-nowrap", className)}
    >
      {s === "out"
        ? "Out of stock"
        : s === "low"
          ? `${available} left`
          : `${available} in stock`}
    </Chip>
  );
}

export function MarginChip({
  pct,
  className,
}: {
  pct: number;
  className?: string;
}) {
  return (
    <Chip
      tone={pct < 0.2 ? "warning" : "success"}
      className={cn("whitespace-nowrap", className)}
    >
      {pct < 0.2 ? <AlertTriangleIcon aria-hidden className="size-3" /> : null}
      {formatPercent(pct)} margin
    </Chip>
  );
}

const RETURN_STATUS: Record<
  Return["status"],
  { label: string; tone: StatusTone; icon: LucideIcon }
> = {
  requested: { label: "Requested", tone: "warning", icon: ClockIcon },
  approved: {
    label: "Approved · awaiting item",
    tone: "info",
    icon: TruckIcon,
  },
  received: { label: "Received – review", tone: "warning", icon: PackageIcon },
  "awaiting-approval": {
    label: "Waiting for Finance",
    tone: "info",
    icon: ClockIcon,
  },
  refunded: { label: "Refunded", tone: "success", icon: CheckCircle2Icon },
  rejected: { label: "Rejected", tone: "danger", icon: XCircleIcon },
};
export const returnStatusLabel = (s: Return["status"]) =>
  RETURN_STATUS[s].label;
export function ReturnStatusChip({ status }: { status: Return["status"] }) {
  const s = RETURN_STATUS[status];
  return (
    <Chip tone={s.tone} className="whitespace-nowrap [&_svg]:size-3">
      <s.icon aria-hidden />
      {s.label}
    </Chip>
  );
}
export const REASON_LABEL: Record<Return["reason"], string> = {
  damaged: "Damaged in delivery",
  "wrong-item": "Wrong item",
  "changed-mind": "Changed mind",
  "late-delivery": "Late delivery",
  defective: "Defective",
};

const PO_STATUS: Record<
  PurchaseOrder["status"],
  { label: string; tone: StatusTone; icon: LucideIcon }
> = {
  draft: { label: "Draft", tone: "neutral", icon: CircleDashedIcon },
  "pending-approval": {
    label: "Awaiting approval",
    tone: "warning",
    icon: ClockIcon,
  },
  sent: { label: "Sent", tone: "info", icon: TruckIcon },
  "partially-received": {
    label: "Partially received",
    tone: "brand",
    icon: PackageIcon,
  },
  received: { label: "Received", tone: "success", icon: PackageCheckIcon },
  cancelled: { label: "Cancelled", tone: "neutral", icon: XCircleIcon },
};
export const poStatusLabel = (s: PurchaseOrder["status"]) => PO_STATUS[s].label;
export function PoStatusChip({ status }: { status: PurchaseOrder["status"] }) {
  const s = PO_STATUS[status];
  return (
    <Chip tone={s.tone} className="whitespace-nowrap [&_svg]:size-3">
      <s.icon aria-hidden />
      {s.label}
    </Chip>
  );
}

/** Product cell for tables and pickers: thumb, name (wraps to 2 lines), SKU · meta. */
export function ProductCell({
  product,
  sku,
  meta,
  size = "sm",
}: {
  product: Pick<Product, "name" | "category">;
  sku: string;
  meta?: ReactNode;
  size?: "xs" | "sm" | "md";
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <ProductThumb product={product} size={size} />
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm leading-snug font-medium text-ink">
          {product.name}
        </span>
        <span className="block truncate text-xs text-ink-4">
          <span className="font-mono">{sku}</span>
          {meta ? <> · {meta}</> : null}
        </span>
      </span>
    </span>
  );
}

/** "078 *** 2219" — numbers are masked until revealed. */
export const maskPhone = (p?: string) => {
  if (!p) return "";
  const d = p.replace(/\D/g, "").replace(/^250/, "0");
  return `${d.slice(0, 3)} *** ${d.slice(-4)}`;
};
