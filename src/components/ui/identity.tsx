import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "./avatar";

const sizes = {
  xs: "size-6",
  sm: "size-8",
  md: "size-9",
  lg: "size-10",
};
// On the fallback itself: shadcn's AvatarFallback sets text-sm, which overrides a parent size.
const textSizes = {
  xs: "text-[9px]",
  sm: "text-[11px]",
  md: "text-[12px]",
  lg: "text-[13px]",
};

/** Initials-only avatar (PEC never shows photos). */
export function PersonAvatar({
  name,
  size = "sm",
  className,
}: {
  name: string;
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <Avatar className={cn(sizes[size], className)} title={name}>
      <AvatarFallback className={cn("bg-sunken font-semibold tracking-tight text-ink-2", textSizes[size])}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Overlapping avatars with "+N". Each sits on a surface ring and later ones never clip earlier ones. */
export function PeopleStack({
  names,
  max = 3,
}: {
  names: string[];
  max?: number;
}) {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return (
    <span
      className="inline-flex items-center"
      aria-label={names.join(", ")}
      role="img"
    >
      {shown.map((n, i) => (
        <PersonAvatar
          key={`${n}-${i}`}
          name={n}
          size="sm"
          className={cn("relative ring-2 ring-surface", i > 0 && "-ml-1.5")}
        />
      ))}
      {rest > 0 ? (
        <span className="relative -ml-1.5 grid size-8 place-items-center rounded-full bg-sunken text-[11px] font-semibold text-ink-3 tabular-nums ring-2 ring-surface">
          +{rest}
        </span>
      ) : null}
    </span>
  );
}

/** Rounded square with initials: suppliers, parties, companies (KC, RC, SP). */
export function InitialsSquare({
  name,
  size = "sm",
  className,
}: {
  name: string;
  size?: "sm" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center border border-line bg-subtle font-semibold text-ink-2",
        size === "lg"
          ? "size-12 rounded-[12px] text-base"
          : "size-8 rounded-[8px] text-[11px]",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

const fileTones: Record<string, string> = {
  pdf: "bg-danger-tint text-danger",
  xlsx: "bg-success-tint text-success",
  csv: "bg-success-tint text-success",
  jpg: "bg-info-tint text-info",
  png: "bg-info-tint text-info",
  docx: "bg-info-tint text-info",
};

/** 28 px tinted square with the 3–4 letter file type. */
export function FileTypeIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-[6px] text-[9px] font-bold uppercase",
        fileTones[ext] ?? "bg-neutral-tint text-neutral",
        className,
      )}
    >
      {ext.slice(0, 4) || "file"}
    </span>
  );
}

/** 2×2 pixel mark at stepped opacities: the PEC brand motif (logo, section icons). */
export function PixelMark({ className, color = "var(--brand)" }: { className?: string; color?: string }) {
  return (
    <span aria-hidden className={cn("grid size-3 shrink-0 grid-cols-2 gap-px", className)}>
      {[0.35, 1, 0.65, 0.85].map((o, i) => (
        <span key={i} className="rounded-[1px]" style={{ background: color, opacity: o }} />
      ))}
    </span>
  );
}

/** PEC mark (+ wordmark). */
export function Logo({ wordmark = true, className }: { wordmark?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="grid size-8 place-items-center rounded-control border border-line bg-surface shadow-button">
        <PixelMark className="size-3.5" />
      </span>
      {wordmark ? <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink">PEC</span> : null}
    </span>
  );
}
