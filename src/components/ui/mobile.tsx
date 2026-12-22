"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StateTone =
  "brand" | "danger" | "neutral" | "warning" | "success" | "info";

const stateTones: Record<StateTone, string> = {
  brand: "bg-brand-tint text-brand-ink",
  danger: "bg-danger-tint text-danger",
  neutral: "bg-subtle text-ink-4 ring-1 ring-line",
  warning: "bg-warning-tint text-warning",
  success: "bg-success-tint text-success",
  info: "bg-info-tint text-info",
};

const stateSizes = {
  sm: "size-10 [&_svg]:size-5",
  md: "size-12 [&_svg]:size-6",
  // S62: 48 phone · 56 tablet · 64 desktop.
  lg: "size-12 md:size-14 lg:size-16 [&_svg]:size-6 md:[&_svg]:size-7 lg:[&_svg]:size-8",
};

/** Icon inside a tinted circle: the face of every system state (S62). */
export function StateIcon({
  tone = "brand",
  size = "md",
  children,
  className,
}: {
  tone?: StateTone;
  size?: keyof typeof stateSizes;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      data-slot="state-icon"
      className={cn(
        "grid shrink-0 place-items-center rounded-full",
        stateTones[tone],
        stateSizes[size],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Grab bar on top of a bottom sheet. Decorative; the sheet itself is the drag target. */
export function DragHandle({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "mx-auto block h-1 w-10 shrink-0 rounded-full bg-line-strong",
        className,
      )}
    />
  );
}

/** 72 px camera shutter: white ring, inner disc shrinks on press, spinner ring while busy. */
export function ShutterButton({
  onPress,
  busy,
  disabled,
  label = "Take photo",
  className,
}: {
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      onClick={onPress}
      className={cn(
        "group relative grid size-[72px] shrink-0 place-items-center rounded-full border-4 border-white outline-none",
        "focus-visible:ring-4 focus-visible:ring-brand-ring disabled:opacity-60",
        className,
      )}
    >
      <span className="size-[56px] rounded-full bg-white transition-transform duration-150 group-active:scale-90 motion-reduce:transition-none" />
      {busy ? (
        <span className="absolute -inset-1 animate-spin rounded-full border-4 border-transparent border-t-brand motion-reduce:animate-none" />
      ) : null}
    </button>
  );
}

const frameTones = {
  brand: "border-brand",
  success: "border-success",
  danger: "border-danger",
  white: "border-white/90",
};

/** Corner brackets over a camera view. Dims outside the frame unless `dim={false}`. */
export function ScanFrame({
  tone = "brand",
  shape = "receipt",
  dim = true,
  className,
}: {
  tone?: keyof typeof frameTones;
  /** receipt = tall rectangle, square = QR. */
  shape?: "receipt" | "square";
  dim?: boolean;
  className?: string;
}) {
  const corner = cn(
    "absolute size-8 border-[4px] transition-colors motion-reduce:transition-none",
    frameTones[tone],
  );
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 grid place-items-center",
        className,
      )}
    >
      <div
        className={cn(
          "relative rounded-[20px]",
          shape === "square"
            ? "aspect-square w-[min(64vw,240px)]"
            : "aspect-[3/4] w-[min(78%,340px)] max-h-[70%]",
          dim && "shadow-[0_0_0_200vmax_rgba(0,0,0,0.35)]",
        )}
      >
        <span
          className={cn(
            corner,
            "top-0 left-0 rounded-tl-[20px] border-r-0 border-b-0",
          )}
        />
        <span
          className={cn(
            corner,
            "top-0 right-0 rounded-tr-[20px] border-b-0 border-l-0",
          )}
        />
        <span
          className={cn(
            corner,
            "bottom-0 left-0 rounded-bl-[20px] border-t-0 border-r-0",
          )}
        />
        <span
          className={cn(
            corner,
            "right-0 bottom-0 rounded-br-[20px] border-t-0 border-l-0",
          )}
        />
      </div>
    </div>
  );
}

const pillTones = {
  neutral: "bg-black/55 text-white",
  success: "bg-success/90 text-white",
  warning: "bg-warning-fill/95 text-ink",
  danger: "bg-danger/90 text-white",
};

/** Status pill floating over a camera or photo ("Receipt found · hold still"). Announced politely. */
export function OverlayPill({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: keyof typeof pillTones;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium backdrop-blur-sm [&_svg]:size-3.5",
        pillTones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
