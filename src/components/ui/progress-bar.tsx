import { type StatusTone, toneBg } from "@/lib/tones";
import { cn } from "@/lib/utils";

type Segment = { value: number; tone: StatusTone; label?: string };

type ProgressBarProps = {
  /** 0–1. Values above 1 show an overflow notch (over budget). */
  value?: number;
  /** Stacked segments (0–1 each) instead of a single value. */
  segments?: Segment[];
  tone?: StatusTone;
  /** Thin vertical tick, e.g. "97% of the year so far". */
  pace?: number;
  /** Auto tone: <80% brand, ≥80% warning, >100% danger. */
  autoTone?: boolean;
  label?: string;
  className?: string;
};

export function ProgressBar({
  value = 0,
  segments,
  tone = "brand",
  pace,
  autoTone,
  label,
  className,
}: ProgressBarProps) {
  const t: StatusTone = autoTone
    ? value > 1
      ? "danger"
      : value >= 0.8
        ? "warning"
        : tone
    : tone;
  const pct = (n: number) => `${Math.max(0, Math.min(1, n)) * 100}%`;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(
        (segments ? segments.reduce((s, x) => s + x.value, 0) : value) * 100,
      )}
      className={cn(
        "relative h-2 w-full overflow-visible rounded-full bg-divider",
        className,
      )}
    >
      <div className="flex h-full overflow-hidden rounded-full">
        {segments ? (
          segments.map((s, i) => (
            <div
              key={i}
              className={toneBg[s.tone]}
              style={{ width: pct(s.value) }}
              title={s.label}
            />
          ))
        ) : (
          <div
            className={cn(
              "rounded-full transition-[width] duration-500 ease-standard",
              toneBg[t],
            )}
            style={{ width: pct(value) }}
          />
        )}
      </div>
      {value > 1 ? (
        <span
          aria-hidden
          className="absolute -top-0.5 right-0 h-3 w-1 rounded-full bg-danger ring-2 ring-surface"
        />
      ) : null}
      {pace !== undefined ? (
        <span
          aria-hidden
          className="absolute -top-1 h-4 w-px bg-ink-3"
          style={{ left: pct(pace) }}
        />
      ) : null}
    </div>
  );
}
