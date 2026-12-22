"use client";

import {
  AlertTriangleIcon,
  CameraIcon,
  CameraOffIcon,
  CheckIcon,
  ChevronRightIcon,
  CloudUploadIcon,
  MoreHorizontalIcon,
  PencilIcon,
  RefreshCwIcon,
  ScanLineIcon,
  XIcon,
  ZapIcon,
  ZapOffIcon,
} from "lucide-react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { ActionItem } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OverlayPill, ScanFrame, ShutterButton } from "@/components/ui/mobile";
import { Money } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useCamera } from "@/hooks/use-camera";
import { formatRWF } from "@/lib/format";
import {
  confidenceLevel,
  coverage,
  swipeOutcome,
  waitingLabel,
  waitingTone,
} from "@/lib/mobile";
import type { StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";

/* ───────────────────────── MobileActionBar ───────────────────────── */

/**
 * Sticky bottom action bar for phone detail pages (Reject · Ask · Approve 1,850,000).
 * Sits above the safe area and publishes its height as `--toast-offset` so toasts float above it.
 * Last child is the primary and takes the remaining width on phone.
 */
export function MobileActionBar({
  children,
  hint,
  className,
}: {
  children: ReactNode;
  /** Small line under the buttons ("Add receipts or return 670,000 RWF"). */
  hint?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() =>
      root.style.setProperty("--toast-offset", `${el.offsetHeight}px`),
    );
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--toast-offset");
    };
  }, []);
  return (
    <div
      ref={ref}
      className={cn(
        "sticky bottom-(--bottom-nav) z-20 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur",
        className,
      )}
    >
      <div className="flex items-center gap-2 [&>*]:min-h-12 md:[&>*]:min-h-10 [&>*:last-child]:flex-1 md:[&>*:last-child]:flex-none md:justify-end">
        {children}
      </div>
      {hint ? (
        <p className="mt-1.5 text-right text-xs text-ink-4">{hint}</p>
      ) : null}
    </div>
  );
}

/* ───────────────────────── ApprovalCard ───────────────────────── */

/** Phone inbox card: icon tile, 2-line title, department, amount, "Waiting 18 days" chip, optional status. */
export function ApprovalCard({
  title,
  department,
  amount,
  waitingDays,
  status,
  icon,
  href,
  onOpen,
  className,
}: {
  title: string;
  department?: string;
  amount: number;
  waitingDays: number;
  status?: { label: string; tone: StatusTone };
  icon: ReactNode;
  href?: string;
  onOpen?: () => void;
  className?: string;
}) {
  const body = (
    <>
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-subtle text-ink-3 ring-1 ring-line [&_svg]:size-5"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 text-[15px] leading-snug font-medium text-ink">
          {title}
        </span>
        {department ? (
          <span className="text-[13px] text-ink-4">{department}</span>
        ) : null}
        {status ? (
          <Chip tone={status.tone} className="mt-0.5 self-start">
            {status.label}
          </Chip>
        ) : null}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        <Money
          amount={amount}
          unit
          className="text-[15px] font-semibold text-ink"
        />
        <Chip tone={waitingTone(waitingDays)}>{waitingLabel(waitingDays)}</Chip>
      </span>
    </>
  );
  const cls = cn(
    "flex min-h-12 w-full items-start gap-3 rounded-card border border-line bg-surface p-4 text-left outline-none transition-colors",
    "hover:border-line-strong focus-visible:ring-3 focus-visible:ring-brand-ring active:bg-subtle",
    className,
  );
  if (href)
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  return (
    <button type="button" onClick={onOpen} className={cls}>
      {body}
    </button>
  );
}

/* ───────────────────────── SwipeAction ───────────────────────── */

/**
 * Swipe a card right to approve (the caller decides: act now with Undo, or open the sheet) and left to
 * open the reject sheet — a swipe never rejects. Long-press or the ⋯ button opens the same actions as a
 * menu, which is also the keyboard / screen-reader path. Reduced motion: no drag, menu only.
 */
export function SwipeAction({
  children,
  onSwipeRight,
  onSwipeLeft,
  rightLabel = "Approve",
  leftLabel = "Reject…",
  threshold = 0.4,
  disabled,
  actions,
  menuLabel = "Actions",
}: {
  children: ReactNode;
  onSwipeRight?: () => void;
  /** Must open a sheet; never decide on swipe. */
  onSwipeLeft?: () => void;
  rightLabel?: string;
  leftLabel?: string;
  threshold?: number;
  disabled?: boolean;
  /** Same actions for menu / keyboard. */
  actions: ActionItem[];
  menuLabel?: string;
}) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const wrap = useRef<HTMLDivElement>(null);
  const press = useRef(0);
  const armed = useRef<"none" | "right" | "left">("none");
  const [menu, setMenu] = useState(false);
  const canDrag = !disabled && !reduced && Boolean(onSwipeRight || onSwipeLeft);
  const rightOpacity = useTransform(x, [0, 40], [0, 1]);
  const leftOpacity = useTransform(x, [-40, 0], [1, 0]);

  const cancelPress = () => clearTimeout(press.current);
  return (
    <div ref={wrap} className="relative isolate overflow-hidden rounded-card">
      {canDrag ? (
        <div
          aria-hidden
          className="absolute inset-0 -z-10 flex items-center justify-between text-sm font-semibold"
        >
          <motion.span
            style={{ opacity: rightOpacity }}
            className="flex h-full items-center gap-2 bg-success px-5 text-white"
          >
            <CheckIcon className="size-5" /> {rightLabel}
          </motion.span>
          <motion.span
            style={{ opacity: leftOpacity }}
            className="ml-auto flex h-full items-center gap-2 bg-ink-2 px-5 text-white"
          >
            {leftLabel}
          </motion.span>
        </div>
      ) : null}
      <motion.div
        style={{ x }}
        drag={canDrag ? "x" : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{
          left: onSwipeLeft ? 0.9 : 0.1,
          right: onSwipeRight ? 0.9 : 0.1,
        }}
        dragSnapToOrigin
        dragDirectionLock
        onDragStart={cancelPress}
        onDrag={(_, info) => {
          const w = wrap.current?.offsetWidth ?? 0;
          const now = swipeOutcome(info.offset.x, w, 0, threshold);
          if (now !== armed.current) {
            armed.current = now;
            if (now !== "none") navigator.vibrate?.(10);
          }
        }}
        onDragEnd={(_, info) => {
          armed.current = "none";
          const out = swipeOutcome(
            info.offset.x,
            wrap.current?.offsetWidth ?? 0,
            info.velocity.x,
            threshold,
          );
          if (out === "right") onSwipeRight?.();
          if (out === "left") onSwipeLeft?.();
        }}
        onPointerDown={() => {
          cancelPress();
          press.current = window.setTimeout(() => {
            navigator.vibrate?.(10);
            setMenu(true);
          }, 500);
        }}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu(true);
        }}
        className="relative touch-pan-y bg-surface select-none"
      >
        {children}
        <DropdownMenu open={menu} onOpenChange={setMenu}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={menuLabel}
              className="absolute right-1 bottom-1 grid size-12 place-items-center rounded-full text-ink-4 outline-none hover:bg-subtle focus-visible:ring-3 focus-visible:ring-brand-ring md:size-9"
            >
              <MoreHorizontalIcon className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            {actions.map((a, i) =>
              a === "separator" ? (
                <DropdownMenuSeparator key={i} />
              ) : (
                <DropdownMenuItem
                  key={a.label}
                  onSelect={a.onSelect}
                  disabled={a.disabled}
                  variant={a.danger ? "destructive" : "default"}
                  className="min-h-11 md:min-h-8"
                >
                  {a.icon}
                  {a.label}
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </motion.div>
    </div>
  );
}

/* ───────────────────────── ReasonChips ───────────────────────── */

/** Single-select reason chips ("Over budget", "Missing quotes" …). The "Other" chip reveals a required note. */
export function ReasonChips({
  options,
  value,
  onChange,
  label = "Reason",
  otherOption = "Other",
  note,
  onNoteChange,
  minNote = 10,
}: {
  options: string[];
  value?: string;
  onChange: (value: string) => void;
  label?: string;
  otherOption?: string;
  note?: string;
  onNoteChange?: (note: string) => void;
  /** Minimum characters when "Other" is picked. */
  minNote?: number;
}) {
  const id = useId();
  const other = value === otherOption;
  const short = other && (note ?? "").trim().length < minNote;
  const all = options.includes(otherOption)
    ? options
    : [...options, otherOption];
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium text-ink-2">{label}</legend>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-2"
      >
        {all.map((o) => {
          const on = o === value;
          return (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o)}
              className={cn(
                "inline-flex min-h-12 items-center gap-1.5 rounded-full border px-4 text-sm outline-none transition-colors md:min-h-9",
                "focus-visible:ring-3 focus-visible:ring-brand-ring",
                on
                  ? "border-brand bg-brand-tint font-medium text-brand-ink"
                  : "border-line bg-surface text-ink-2 hover:bg-subtle",
              )}
            >
              {on ? <CheckIcon className="size-4" aria-hidden /> : null}
              {o}
            </button>
          );
        })}
      </div>
      {other && onNoteChange ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="sr-only">
            Say why
          </label>
          <Textarea
            id={id}
            autoFocus
            value={note ?? ""}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="Say why, so the requester can fix it"
            aria-invalid={short && (note ?? "").length > 0 ? true : undefined}
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} className="text-xs text-ink-4">
            {short
              ? `At least ${minNote} characters.`
              : "Thanks — this goes to the requester."}
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}

/* ───────────────────────── ReadFieldRow ───────────────────────── */

/**
 * One field read from a receipt. Tap to edit inline. Shows "Read from receipt" (high confidence),
 * "Check this" (low), "Type it" (not read), or "Edited". Validation badge / error on the right / below.
 */
export function ReadFieldRow({
  label,
  value,
  onChange,
  confidence,
  edited,
  status,
  error,
  placeholder = "Type it",
  inputMode,
  display,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  /** 0–1 from the reader; undefined = not read. */
  confidence?: number;
  edited?: boolean;
  /** "Matches supplier", "Valid format", "18% · claimable". */
  status?: { tone: StatusTone; text: string };
  error?: string;
  placeholder?: string;
  inputMode?: "text" | "numeric" | "decimal";
  /** Formatted read-only view ("109 887 214"); defaults to value. */
  display?: ReactNode;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const level = confidenceLevel(confidence);
  const source = edited
    ? { icon: <PencilIcon />, text: "Edited", cls: "text-ink-4" }
    : level === "high"
      ? { icon: <CheckIcon />, text: "Read from receipt", cls: "text-success" }
      : level === "low"
        ? {
            icon: <AlertTriangleIcon />,
            text: "Check this",
            cls: "text-warning",
          }
        : null;
  const empty = !value;
  return (
    <div
      className={cn(
        "flex min-h-14 flex-col gap-0.5 border-b border-line px-4 py-2.5 last:border-b-0",
        (error || (empty && !editing)) && "bg-warning-soft",
        error && "bg-danger-soft",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs text-ink-4">
          {label}
        </label>
        {source ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[11px] [&_svg]:size-3",
              source.cls,
            )}
          >
            {source.icon}
            {source.text}
          </span>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2">
        {editing && onChange ? (
          <input
            id={id}
            autoFocus
            value={value}
            inputMode={inputMode}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => e.key === "Enter" && setEditing(false)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-err` : undefined}
            className="min-h-9 w-full min-w-0 rounded-control border border-line bg-surface px-2 text-base font-medium outline-none focus:border-brand focus:ring-3 focus:ring-brand-ring md:text-[15px]"
          />
        ) : (
          <button
            id={id}
            type="button"
            disabled={!onChange}
            onClick={() => setEditing(true)}
            aria-label={`${label}: ${value || "not read"}. Edit`}
            className="-mx-1 flex min-h-9 min-w-0 flex-1 items-center rounded-[6px] px-1 text-left text-[15px] font-medium text-ink outline-none focus-visible:ring-3 focus-visible:ring-brand-ring disabled:cursor-default"
          >
            {empty ? (
              <span className="font-normal text-warning">{placeholder}</span>
            ) : (
              (display ?? value)
            )}
          </button>
        )}
        {status && !editing ? (
          <Chip tone={status.tone}>{status.text}</Chip>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ───────────────────────── ReceiptLineCard ───────────────────────── */

/** A requisition line and its receipt: thumbnail when covered, "Scan" when it still needs one. */
export function ReceiptLineCard({
  name,
  amount,
  state,
  proof,
  thumbSrc,
  onScan,
  onOpen,
}: {
  name: string;
  amount: number;
  /** covered = has receipt; needs = none yet; queued = captured offline, waiting to upload. */
  state: "covered" | "needs" | "queued";
  /** "Receipt EBM" / "Other proof". */
  proof?: string;
  thumbSrc?: string;
  onScan?: () => void;
  onOpen?: () => void;
}) {
  const badge =
    state === "covered" ? (
      <Chip tone="success">
        <CheckIcon className="size-3" aria-hidden /> {proof ?? "Receipt EBM"}
      </Chip>
    ) : state === "queued" ? (
      <Chip tone="info">
        <CloudUploadIcon className="size-3" aria-hidden /> Waiting to upload
      </Chip>
    ) : (
      <Chip tone="warning">
        <AlertTriangleIcon className="size-3" aria-hidden /> Needs receipt
      </Chip>
    );
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-[15px] leading-snug font-medium text-ink">
          {name} · <Money amount={amount} />
        </p>
        <span className="self-start">{badge}</span>
      </div>
      {state !== "needs" && thumbSrc ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open receipt for ${name}`}
          className="size-14 shrink-0 overflow-hidden rounded-[10px] border border-line outline-none focus-visible:ring-3 focus-visible:ring-brand-ring"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- blob/object URLs */}
          <img src={thumbSrc} alt="" className="size-full object-cover" />
        </button>
      ) : state === "needs" && onScan ? (
        <Button
          onClick={onScan}
          className="min-h-12 md:min-h-9"
          aria-label={`Scan receipt for ${name}`}
        >
          <ScanLineIcon /> Scan
        </Button>
      ) : null}
    </div>
  );
}

/* ───────────────────────── CoverageCard ───────────────────────── */

/** "1,180,000 of 1,850,000 RWF covered" + bar + what's left and by when. */
export function CoverageCard({
  paid,
  covered,
  returned = 0,
  due,
}: {
  paid: number;
  covered: number;
  returned?: number;
  /** "28 Dec". */
  due?: string;
}) {
  const c = coverage(paid, covered, returned);
  return (
    <section
      aria-label="Receipt coverage"
      className="rounded-card border border-line bg-surface p-4"
    >
      <p className="text-[15px] font-medium text-ink">
        <Money amount={covered} /> of <Money amount={paid} unit /> covered
      </p>
      <ProgressBar
        value={c.ratio}
        tone={c.canSend ? "success" : "brand"}
        label="Covered by receipts"
        className="mt-3"
      />
      <p
        className={cn(
          "mt-2 text-[13px]",
          c.over > 0
            ? "text-warning"
            : c.canSend
              ? "text-success"
              : "text-warning",
        )}
      >
        {c.over > 0
          ? `Receipts exceed the paid amount by ${formatRWF(c.over)} — Finance will check`
          : c.canSend
            ? "Fully covered · ready to send to Finance"
            : `${formatRWF(c.remaining)} RWF still needs receipts${due ? ` · due ${due}` : ""}`}
        {returned > 0 ? (
          <span className="text-ink-4"> · {formatRWF(returned)} returned</span>
        ) : null}
      </p>
    </section>
  );
}

/* ───────────────────────── UploadQueueList ───────────────────────── */

export type QueueState = "queued" | "uploading" | "failed" | "done";
export type QueueItem = {
  id: string;
  label: string;
  detail?: string;
  thumbSrc?: string;
  state: QueueState;
};

const queueCopy: Record<QueueState, { text: string; tone: StatusTone }> = {
  queued: { text: "Waiting", tone: "neutral" },
  uploading: { text: "Uploading…", tone: "info" },
  failed: { text: "Didn't upload", tone: "danger" },
  done: { text: "Uploaded", tone: "success" },
};

/** One captured file waiting to sync. */
export function QueueItemRow({
  item,
  onRetry,
}: {
  item: QueueItem;
  onRetry?: (id: string) => void;
}) {
  const q = queueCopy[item.state];
  return (
    <li className="flex min-h-14 items-center gap-3 px-4 py-2.5">
      <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-subtle text-ink-4 ring-1 ring-line">
        {item.thumbSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob/object URLs
          <img src={item.thumbSrc} alt="" className="size-full object-cover" />
        ) : (
          <CameraIcon className="size-4" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">
          {item.label}
        </span>
        {item.detail ? (
          <span className="block truncate text-xs text-ink-4">
            {item.detail}
          </span>
        ) : null}
      </span>
      {item.state === "uploading" ? (
        <Spinner className="size-4 text-info" />
      ) : null}
      <Chip tone={q.tone}>{q.text}</Chip>
      {item.state === "failed" && onRetry ? (
        <Button
          variant="outline"
          size="sm"
          className="min-h-12 md:min-h-8"
          onClick={() => onRetry(item.id)}
        >
          <RefreshCwIcon /> Retry
        </Button>
      ) : null}
    </li>
  );
}

/** Captures waiting to upload ("3 receipts waiting to upload"), per-item state, Retry on failures. */
export function UploadQueueList({
  items,
  onRetry,
  title,
}: {
  items: QueueItem[];
  onRetry?: (id: string) => void;
  title?: string;
}) {
  if (!items.length) return null;
  const waiting = items.filter((i) => i.state !== "done").length;
  return (
    <section className="overflow-hidden rounded-card border border-line bg-surface">
      <h3
        aria-live="polite"
        className="border-b border-line bg-subtle px-4 py-2 text-xs font-medium text-ink-3"
      >
        {title ?? (waiting ? `${waiting} waiting to upload` : "All uploaded")}
      </h3>
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <QueueItemRow key={i.id} item={i} onRetry={onRetry} />
        ))}
      </ul>
    </section>
  );
}

/* ───────────────────────── CameraCapture ───────────────────────── */

/**
 * Full-bleed camera for receipts (black, no shell): top bar (close, title, torch), status pill,
 * ScanFrame, bottom bar (last thumbnail, shutter, "Done (n)"), upload link. Denied → upload fallback.
 * `preview` replaces the live camera (demo / gallery / tests).
 */
export function CameraCapture({
  title,
  onClose,
  onCapture,
  onUpload,
  onDone,
  count = 0,
  lastThumb,
  onOpenLast,
  pill,
  frameTone = "brand",
  busy,
  enabled = true,
  preview,
  capturePreview,
}: {
  title: string;
  onClose: () => void;
  onCapture: (photo: Blob) => void;
  onUpload: (file: File) => void;
  onDone?: () => void;
  /** Saved so far: "Done (1)". */
  count?: number;
  lastThumb?: string;
  onOpenLast?: () => void;
  /** "Receipt found · hold still". */
  pill?: { text: string; tone?: "neutral" | "success" | "warning" | "danger" };
  frameTone?: "brand" | "success" | "danger" | "white";
  busy?: boolean;
  /** false pauses the stream (sheet open over it). */
  enabled?: boolean;
  preview?: ReactNode;
  /** With `preview`: what the shutter captures (demo / headless). */
  capturePreview?: () => Promise<Blob | null | undefined>;
}) {
  const { videoRef, status, torchSupported, torch, setTorch, capture } = useCamera({ enabled: enabled && !preview });
  const file = useRef<HTMLInputElement>(null);
  const denied = !preview && status === "denied";
  const shoot = async () => {
    const b = preview && capturePreview ? await capturePreview() : await capture();
    if (b) onCapture(b);
  };
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-black text-white">
      <div className="absolute inset-0">
        {preview ?? (
          <video
            ref={videoRef}
            muted
            playsInline
            aria-label="Camera view"
            className="size-full object-cover"
          />
        )}
      </div>
      {!denied ? <ScanFrame tone={frameTone} /> : null}

      <header className="relative z-10 flex items-center gap-2 bg-gradient-to-b from-black/60 to-transparent px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="grid size-12 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-brand-ring"
        >
          <XIcon className="size-6" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-center text-[15px] font-medium">
          {title}
        </h1>
        {torchSupported ? (
          <button
            type="button"
            onClick={() => void setTorch(!torch)}
            aria-pressed={torch}
            aria-label="Flash"
            className="grid size-12 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-brand-ring"
          >
            {torch ? (
              <ZapIcon className="size-5" />
            ) : (
              <ZapOffIcon className="size-5" />
            )}
          </button>
        ) : (
          <span className="size-12" />
        )}
      </header>

      <div className="relative z-10 flex justify-center pt-2">
        {denied ? null : status === "starting" && !preview ? (
          <OverlayPill icon={<Spinner />}>Starting camera…</OverlayPill>
        ) : pill ? (
          <OverlayPill tone={pill.tone}>{pill.text}</OverlayPill>
        ) : null}
      </div>

      {denied ? (
        <div className="relative z-10 m-auto flex max-w-xs flex-col items-center gap-3 p-6 text-center">
          <CameraOffIcon className="size-10 text-white/70" aria-hidden />
          <p className="text-base font-semibold">
            Camera blocked — upload a photo instead
          </p>
          <p className="text-sm text-white/70">
            Allow the camera in your browser settings to scan. Nothing is lost.
          </p>
          <Button
            className="min-h-12 w-full"
            onClick={() => file.current?.click()}
          >
            Upload a photo or PDF
          </Button>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      <footer className="relative z-10 bg-gradient-to-t from-black/70 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {!denied ? (
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="mx-auto mb-4 block min-h-12 rounded-full px-4 text-sm text-white/80 underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-brand-ring"
          >
            Or upload a PDF / photo
          </button>
        ) : null}
        <div className="mx-auto flex max-w-md items-center justify-between">
          {lastThumb ? (
            <button
              type="button"
              onClick={onOpenLast}
              aria-label="Open last receipt"
              className="size-12 overflow-hidden rounded-[10px] border-2 border-white/80 outline-none focus-visible:ring-3 focus-visible:ring-brand-ring"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- blob/object URLs */}
              <img src={lastThumb} alt="" className="size-full object-cover" />
            </button>
          ) : (
            <span className="size-12" />
          )}
          <ShutterButton
            onPress={() => void shoot()}
            busy={busy}
            disabled={denied || (!preview && status !== "on")}
          />
          {onDone ? (
            <Button
              variant="outline"
              onClick={onDone}
              className="min-h-12 rounded-full border-white/40 bg-black/40 text-white hover:bg-black/60 hover:text-white"
            >
              Done ({count}) <ChevronRightIcon />
            </Button>
          ) : (
            <span className="size-12" />
          )}
        </div>
      </footer>
      <input
        ref={file}
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUpload(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}
