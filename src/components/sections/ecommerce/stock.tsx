"use client";

import {
  ArrowRightIcon,
  BoxesIcon,
  CalendarXIcon,
  CheckCircle2Icon,
  CircleHelpIcon,
  ImageIcon,
  MinusIcon,
  PackageMinusIcon,
  PackagePlusIcon,
  PenLineIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchCheckIcon,
  TriangleAlertIcon,
  TruckIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ecommerceApi } from "@/data/api";
import { STOCK_WRITE_OFF_THRESHOLD, vatOnNet } from "@/domain/rules";
import type { Product, StockAdjustment } from "@/domain/ecommerce";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProductThumb } from "./parts";

/** Number stepper with − / + and optional preset chips (S30 quantity, S31 receive). */
export function QtyStepper({
  value,
  onChange,
  min = 0,
  max,
  label,
  size = "md",
  id,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  label: string;
  size?: "sm" | "md" | "lg";
  id?: string;
}) {
  const clamp = (n: number) =>
    Math.max(min, max !== undefined ? Math.min(max, n) : n);
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-control border border-line bg-surface shadow-xs",
        size === "lg" ? "h-12" : size === "sm" ? "h-8" : "h-10",
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size={size === "sm" ? "icon-sm" : "icon"}
        aria-label={`Decrease ${label}`}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - 1))}
      >
        <MinusIcon />
      </Button>
      <input
        id={id}
        aria-label={label}
        inputMode="numeric"
        value={String(value)}
        onChange={(e) =>
          onChange(clamp(Number(e.target.value.replace(/\D/g, "") || 0)))
        }
        className={cn(
          "w-12 rounded-sm bg-transparent text-center font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-brand-ring",
          size === "lg" ? "text-xl" : "text-sm",
        )}
      />
      <Button
        type="button"
        variant="ghost"
        size={size === "sm" ? "icon-sm" : "icon"}
        aria-label={`Increase ${label}`}
        disabled={max !== undefined && value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        <PlusIcon />
      </Button>
    </div>
  );
}

/**
 * On hand / reserved / incoming with a stock-level bar (available, reorder marker, max) and
 * the reason in words when below the reorder point. Used by S29 panel, S30 rows, S31 impact.
 */
export function StockPositionPanel({
  onHand,
  reserved,
  available,
  incoming,
  incomingPo,
  reorderAt,
  max,
  actions,
}: {
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
  incomingPo?: { ref: string; due: string };
  reorderAt: number;
  max: number;
  actions?: ReactNode;
}) {
  const state = available <= 0 ? "out" : available <= reorderAt ? "low" : "ok";
  const scale = Math.max(max, onHand, reorderAt) || 1;
  return (
    <section
      aria-label="Stock position"
      className={cn(
        "rounded-card border p-4",
        state === "out"
          ? "border-danger/30 bg-danger-soft"
          : state === "low"
            ? "border-warning/30 bg-warning-soft"
            : "border-line bg-surface",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <BoxesIcon
          className={cn(
            "size-5",
            state === "out"
              ? "text-danger"
              : state === "low"
                ? "text-warning"
                : "text-success",
          )}
          aria-hidden
        />
        <span className="text-lg font-semibold tabular-nums">
          {available} available
        </span>
        <span className="text-sm text-ink-3">
          {state === "out"
            ? "· Out of stock"
            : state === "low"
              ? `· Below reorder point (${reorderAt})`
              : `· Above reorder point (${reorderAt})`}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-ink-4">On hand</dt>
          <dd className="text-base font-semibold tabular-nums">{onHand}</dd>
        </div>
        <div>
          <dt className="text-ink-4">Reserved</dt>
          <dd className="text-base font-semibold tabular-nums">{reserved}</dd>
          <dd className="text-xs text-ink-4">open orders</dd>
        </div>
        <div>
          <dt className="text-ink-4">Incoming</dt>
          <dd className="text-base font-semibold tabular-nums">{incoming}</dd>
          {incomingPo ? (
            <dd className="text-xs text-ink-4">
              <Link
                href={`/ecommerce/purchases/${incomingPo.ref}`}
                className="font-mono hover:underline"
              >
                {incomingPo.ref}
              </Link>
              , due {formatDate(incomingPo.due, "short")}
            </dd>
          ) : null}
        </div>
      </dl>
      <div className="mt-4">
        <div
          className="relative h-2.5 rounded-full bg-black/[0.06]"
          role="meter"
          aria-label="Stock level"
          aria-valuenow={available}
          aria-valuemin={0}
          aria-valuemax={max}
        >
          <div
            className={cn(
              "h-full rounded-full",
              state === "out"
                ? "bg-danger"
                : state === "low"
                  ? "bg-warning-fill"
                  : "bg-success",
            )}
            style={{
              width: `${Math.max(state === "out" ? 0 : 3, (Math.max(0, available) / scale) * 100)}%`,
            }}
          />
          <span
            aria-hidden
            className="absolute -top-1 h-[18px] w-0.5 rounded bg-ink"
            style={{ left: `${(reorderAt / scale) * 100}%` }}
          />
        </div>
        <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-ink-4">
          <span>Available {available}</span>
          <span>Reorder at {reorderAt}</span>
          <span>Max {max}</span>
        </div>
      </div>
      {actions ? (
        <div className="mt-4 flex flex-wrap justify-end gap-2">{actions}</div>
      ) : null}
    </section>
  );
}

/** Before → after per product, with a loss line for write-offs. Used by S30, S31, S32. */
export function StockImpactCallout({
  changes,
  note,
}: {
  changes: {
    product: Pick<Product, "name" | "category">;
    from: number;
    to: number;
    loss?: number;
    reorderAt?: number;
  }[];
  note?: ReactNode;
}) {
  if (!changes.length) return null;
  const recovered = changes.filter(
    (c) =>
      c.reorderAt !== undefined && c.from <= c.reorderAt && c.to > c.reorderAt,
  );
  return (
    <section
      aria-label="Stock impact"
      className="rounded-card border border-success/25 bg-success-tint/50 p-4"
    >
      <h3 className="mb-3 text-sm font-semibold">Stock impact</h3>
      <ul className="flex flex-col gap-2.5">
        {changes.map((c, i) => (
          <li key={i} className="flex items-center gap-3 text-sm">
            <ProductThumb product={c.product} size="xs" />
            <span className="min-w-0 flex-1 truncate">{c.product.name}</span>
            {c.loss ? (
              <span className="flex items-center gap-1 text-danger">
                <TriangleAlertIcon className="size-3.5" aria-hidden />
                written off · loss {formatRWF(c.loss, true)} at cost
              </span>
            ) : (
              <span className="tabular-nums text-ink-3">
                On hand {c.from}{" "}
                <ArrowRightIcon className="inline size-3" aria-label="to" />{" "}
                <strong className="text-ink">{c.to}</strong>
              </span>
            )}
          </li>
        ))}
      </ul>
      {recovered.length || note ? (
        <p className="mt-3 flex items-start gap-2 text-sm text-success">
          <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {note ??
              `${recovered.map((r) => r.product.name).join(", ")} back above reorder point.`}
          </span>
        </p>
      ) : null}
    </section>
  );
}

/** Recent movements: dot, date, label + source link, signed quantity. */
export function StockMovementList({
  items,
  limit,
  viewAllHref,
}: {
  items: {
    movement: { id: string; at: string; qty: number };
    label: string;
    ref?: string;
    href?: string;
  }[];
  limit?: number;
  viewAllHref?: string;
}) {
  const shown = limit ? items.slice(0, limit) : items;
  if (!shown.length)
    return <p className="py-3 text-sm text-ink-4">No stock movements yet.</p>;
  return (
    <div>
      <ul className="divide-y divide-divider">
        {shown.map((m) => (
          <li
            key={m.movement.id}
            className="flex items-center gap-3 py-2 text-sm"
          >
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full",
                m.movement.qty > 0
                  ? "bg-success"
                  : m.label.startsWith("Adjust")
                    ? "bg-warning-fill"
                    : "bg-danger",
              )}
            />
            <span className="w-14 shrink-0 text-ink-4 tabular-nums">
              {formatDate(m.movement.at, "short")}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {m.label}
              {m.ref ? (
                <>
                  {" – "}
                  {m.href ? (
                    <Link
                      href={m.href}
                      className="font-mono text-[13px] text-brand-ink hover:underline"
                    >
                      {m.ref}
                    </Link>
                  ) : (
                    <span className="font-mono text-[13px]">{m.ref}</span>
                  )}
                </>
              ) : null}
            </span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                m.movement.qty > 0 ? "text-success" : "text-danger",
              )}
            >
              {m.movement.qty > 0 ? "+" : "−"}
              {Math.abs(m.movement.qty)}
            </span>
          </li>
        ))}
      </ul>
      {viewAllHref && limit && items.length > limit ? (
        <Link
          href={viewAllHref}
          className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
        >
          All movements <ArrowRightIcon className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}

type Mode = StockAdjustment["mode"];
const REASONS: Record<
  Mode,
  { value: StockAdjustment["reason"]; label: string; icon: ReactNode }[]
> = {
  remove: [
    {
      value: "damaged",
      label: "Damaged in storage",
      icon: <TriangleAlertIcon />,
    },
    { value: "lost", label: "Lost / missing", icon: <CircleHelpIcon /> },
    { value: "expired", label: "Expired", icon: <CalendarXIcon /> },
    {
      value: "returned-to-supplier",
      label: "Returned to supplier",
      icon: <TruckIcon />,
    },
    { value: "other", label: "Other…", icon: <PenLineIcon /> },
  ],
  add: [
    {
      value: "found",
      label: "Found extra in count",
      icon: <SearchCheckIcon />,
    },
    {
      value: "customer-return",
      label: "Customer return (no order)",
      icon: <RotateCcwIcon />,
    },
    { value: "other", label: "Other…", icon: <PenLineIcon /> },
  ],
  set: [
    { value: "count", label: "Stock count", icon: <SearchCheckIcon /> },
    {
      value: "damaged",
      label: "Damaged found in count",
      icon: <TriangleAlertIcon />,
    },
    { value: "other", label: "Other…", icon: <PenLineIcon /> },
  ],
};

export type AdjustTarget = {
  product: Pick<
    Product,
    "id" | "name" | "sku" | "category" | "cost" | "lowStockAt"
  >;
  variantId: string;
  onHand: number;
  reserved: number;
  available: number;
};

/**
 * S30 Adjust stock: Remove / Add / Set exact count, quantity, before → after, reason, note,
 * optional photo. Write-offs post at cost; above 100,000 RWF they go for approval. Undo 10 s.
 */
export function StockAdjustDialog({
  target,
  defaultMode = "remove",
  showCost = true,
  onClose,
  onReorder,
}: {
  target: AdjustTarget;
  defaultMode?: Mode;
  showCost?: boolean;
  onClose: () => void;
  onReorder?: () => void;
}) {
  const id = useId();
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [qty, setQty] = useState(mode === "set" ? target.onHand : 1);
  const [reason, setReason] = useState<StockAdjustment["reason"] | undefined>();
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { product } = target;
  const delta =
    mode === "remove" ? -qty : mode === "add" ? qty : qty - target.onHand;
  const afterOnHand = target.onHand + delta;
  const afterAvail = target.available + delta;
  const loss = delta < 0 ? -delta * product.cost : 0;
  const overThreshold = loss > STOCK_WRITE_OFF_THRESHOLD;
  const presets = [1, 2, 5];

  const switchMode = (m: Mode) => {
    setMode(m);
    setReason(undefined);
    setQty(m === "set" ? target.onHand : 1);
    setErrors({});
  };
  const validate = () => {
    const e: Record<string, string> = {};
    if (mode !== "set" && qty < 1) e.qty = "Enter a quantity of 1 or more.";
    if (mode === "set" && qty < 0)
      e.qty = "Counted quantity must be 0 or more.";
    if (mode === "set" && delta === 0)
      e.qty = "That matches what's on hand. Nothing to adjust.";
    if (delta < 0 && -delta > target.available)
      e.qty = `You can't remove more than ${target.available} available${target.reserved ? ` (${target.reserved} reserved for orders)` : ""}.`;
    if (!reason) e.reason = "Choose a reason.";
    if (reason === "other" && !note.trim()) e.note = "Add a note for 'Other'.";
    setErrors(e);
    return !Object.keys(e).length;
  };
  const submit = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      const r = await ecommerceApi.adjustStock({
        variantId: target.variantId,
        mode,
        qty,
        reason: reason!,
        note,
        hasPhoto: Boolean(photo),
        expectedAvailable: target.available,
      });
      if (r.applied) {
        toastUndo(
          `${product.name}: ${r.before} → ${r.after} on hand${r.adjustment.cost && showCost ? ` · write-off ${formatRWF(r.adjustment.cost, true)}` : ""}`,
          async () => {
            try {
              await ecommerceApi.undoAdjustment(r.adjustment.id);
              notify.success(`${r.adjustment.ref} undone`);
            } catch (e) {
              notify.error("Couldn't undo the adjustment.", {
                description: errorText(e),
              });
            }
          },
        );
        if (r.belowReorder && delta < 0)
          notify.warning(
            `${product.name} is now below reorder point`,
            onReorder
              ? { action: { label: "Create PO", onClick: onReorder } }
              : {},
          );
      } else
        notify.info(
          `Write-off of ${formatRWF(r.adjustment.cost, true)} sent for approval`,
          "Stock changes once it's approved.",
        );
      onClose();
    } catch (e) {
      setErrors({ form: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const label =
    mode === "remove"
      ? `Remove ${qty} unit${qty === 1 ? "" : "s"}`
      : mode === "add"
        ? `Add ${qty} unit${qty === 1 ? "" : "s"}`
        : `Set count to ${qty}`;

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Adjust stock"
      description={
        <span className="flex items-center gap-2">
          {product.name} · <span className="font-mono">{product.sku}</span> ·
          reorder at {product.lowStockAt}
        </span>
      }
      headerExtra={
        <ProductThumb
          product={product}
          size="md"
          className="absolute top-5 right-14 max-sm:hidden"
        />
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={delta < 0 ? "danger" : "default"}
            onClick={submit}
            loading={busy}
          >
            {overThreshold ? "Send for approval" : label}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl
          aria-label="Adjustment type"
          value={mode}
          onChange={switchMode}
          segments={[
            {
              value: "remove",
              label: (
                <span className="flex items-center gap-1.5">
                  <PackageMinusIcon className="size-4" />
                  Remove
                </span>
              ),
            },
            {
              value: "add",
              label: (
                <span className="flex items-center gap-1.5">
                  <PackagePlusIcon className="size-4" />
                  Add
                </span>
              ),
            },
            { value: "set", label: "Set exact count" },
          ]}
        />
        <FormField
          label={mode === "set" ? "Counted on hand" : "Quantity"}
          htmlFor={`${id}-qty`}
          error={errors.qty}
        >
          <div className="flex flex-wrap items-center gap-2">
            <QtyStepper
              id={`${id}-qty`}
              label="quantity"
              size="lg"
              value={qty}
              onChange={(n) => (
                setQty(n),
                setErrors((e) => ({ ...e, qty: "" }))
              )}
              min={mode === "set" ? 0 : 1}
            />
            {mode !== "set" ? (
              <div className="flex gap-1.5" role="group" aria-label="Presets">
                {presets.map((p) => (
                  <Button
                    key={p}
                    type="button"
                    size="sm"
                    variant={qty === p ? "secondary" : "outline"}
                    className="rounded-full tabular-nums"
                    onClick={() => setQty(p)}
                    aria-pressed={qty === p}
                  >
                    {p}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        </FormField>
        <div className="grid grid-cols-2 gap-2 rounded-[12px] border border-line bg-subtle p-3 text-sm">
          <div>
            <div className="text-xs text-ink-4">On hand</div>
            <div className="font-semibold tabular-nums">
              {target.onHand}{" "}
              <ArrowRightIcon
                className="inline size-3.5 text-ink-4"
                aria-label="to"
              />{" "}
              <span className={cn(afterOnHand < 0 && "text-danger")}>
                {afterOnHand}
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-4">Available</div>
            <div className="font-semibold tabular-nums">
              {target.available}{" "}
              <ArrowRightIcon
                className="inline size-3.5 text-ink-4"
                aria-label="to"
              />{" "}
              <span
                className={cn(
                  afterAvail <= product.lowStockAt && "text-warning",
                  afterAvail <= 0 && "text-danger",
                )}
              >
                {afterAvail}
              </span>
            </div>
          </div>
        </div>
        <FormField label="Reason" required error={errors.reason}>
          <RadioGroup
            value={reason ?? ""}
            onValueChange={(v) => (
              setReason(v as StockAdjustment["reason"]),
              setErrors((e) => ({ ...e, reason: "" }))
            )}
            className="gap-1"
          >
            {REASONS[mode].map((r) => (
              <label
                key={r.value}
                className="flex cursor-pointer items-center gap-3 rounded-control px-2 py-1.5 text-sm hover:bg-subtle has-[[data-state=checked]]:bg-brand-tint/60"
              >
                <RadioGroupItem value={r.value} />
                <span className="text-ink-4 [&_svg]:size-4">{r.icon}</span>
                {r.label}
              </label>
            ))}
          </RadioGroup>
        </FormField>
        <FormField
          label="Note"
          htmlFor={`${id}-note`}
          required={reason === "other"}
          error={errors.note}
          aside={
            <span className="text-xs text-ink-4 tabular-nums">
              {note.length}/200
            </span>
          }
        >
          <Textarea
            id={`${id}-note`}
            value={note}
            maxLength={200}
            rows={2}
            placeholder="What happened? e.g. 2 sets dropped during shelf rearrangement"
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
        <div className="flex items-center gap-3">
          {photo ? (
            <span className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
              <img
                src={photo}
                alt="Attached to this adjustment"
                className="size-14 rounded-[10px] object-cover ring-1 ring-line"
              />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setPhoto(undefined)}
                className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-ink text-white"
              >
                <XIcon className="size-3" />
              </button>
            </span>
          ) : null}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-control border border-line px-3 py-2 text-sm font-medium hover:bg-subtle focus-within:ring-3 focus-within:ring-brand-ring">
            <ImageIcon className="size-4" aria-hidden />{" "}
            {photo ? "Change photo" : "Add photo (optional)"}
            <Input
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (
                  !/^image\/(jpeg|png)$/.test(f.type) ||
                  f.size > 10 * 1024 * 1024
                )
                  return setErrors((x) => ({
                    ...x,
                    photo: "Photo must be JPG or PNG, up to 10 MB.",
                  }));
                setPhoto(URL.createObjectURL(f));
              }}
            />
          </label>
          {errors.photo ? (
            <span className="text-xs text-danger">{errors.photo}</span>
          ) : null}
        </div>
        {delta < 0 && showCost ? (
          <Callout tone={overThreshold ? "warning" : "info"}>
            <strong>Write-off {formatRWF(loss, true)} at cost</strong> · posted
            to Finance as stock loss.
            <span className="block text-ink-3">
              Write-offs over {formatRWF(STOCK_WRITE_OFF_THRESHOLD, true)} need
              approval
              {overThreshold ? ", so stock changes once it's approved." : "."}
            </span>
          </Callout>
        ) : afterAvail <= product.lowStockAt && delta < 0 ? (
          <Callout tone="warning">
            Available drops below the reorder point ({product.lowStockAt}).
          </Callout>
        ) : null}
        {errors.form ? (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export type ReorderTarget = {
  product: Pick<
    Product,
    "id" | "name" | "sku" | "category" | "cost" | "supplierId"
  >;
  variantId: string;
  suggested: number;
};

/**
 * S26 Reorder: quick purchase order for one product (supplier, quantity prefilled to reach max,
 * unit cost ex VAT). Within the requester's limit it goes straight to the supplier.
 */
export function QuickPoModal({
  target,
  suppliers,
  onClose,
}: {
  target: ReorderTarget;
  suppliers: { id: string; name: string; leadTimeDays?: number }[];
  onClose: () => void;
}) {
  const id = useId();
  const [supplierId, setSupplierId] = useState(target.product.supplierId);
  const [qty, setQty] = useState(target.suggested);
  const [cost, setCost] = useState<number | null>(target.product.cost ?? null);
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const total = qty * (cost ?? 0);
  const submit = async () => {
    if (qty < 1) return setErr("Order at least 1.");
    if (!cost) return setErr("Enter the unit cost (ex VAT).");
    setBusy(true);
    try {
      const r = await ecommerceApi.createPurchaseOrder({
        supplierId,
        lines: [{ variantId: target.variantId, qty, unitCost: cost }],
      });
      notify.success(
        `Purchase order ${r.po.ref} created for ${qty} × ${target.product.name}.`,
        r.po.status === "sent"
          ? "Sent to the supplier."
          : "Waiting for approval before it goes out.",
      );
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const lead = suppliers.find((s) => s.id === supplierId)?.leadTimeDays;
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Reorder ${target.product.name}`}
      description={<span className="font-mono">{target.product.sku}</span>}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy}>
            Create purchase order
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Supplier"
          htmlFor={`${id}-sup`}
          helper={lead ? `Usually delivers in ${lead} days` : undefined}
        >
          <Select value={supplierId} onValueChange={setSupplierId}>
            <SelectTrigger id={`${id}-sup`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {suppliers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="Quantity"
            htmlFor={`${id}-qty`}
            helper={`Suggested ${target.suggested} to reach max stock`}
          >
            <QtyStepper
              id={`${id}-qty`}
              label="quantity"
              value={qty}
              onChange={setQty}
              min={1}
            />
          </FormField>
          <FormField label="Unit cost (ex VAT)" htmlFor={`${id}-cost`}>
            <MoneyField id={`${id}-cost`} value={cost} onChange={setCost} />
          </FormField>
        </div>
        <Callout tone="info">
          Total {formatRWF(total, true)} + VAT{" "}
          {formatRWF(vatOnNet(total), true)}. The supplier bill is
          created when the goods arrive, for what&apos;s received.
        </Callout>
        {err ? (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
