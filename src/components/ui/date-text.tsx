import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

type DateLike = Date | string | number;

/** Kigali-time date in a <time> element. */
export function DateText({
  value,
  format = "short",
  className,
}: {
  value: DateLike;
  format?: Parameters<typeof formatDate>[1];
  className?: string;
}) {
  return (
    <time dateTime={new Date(value).toISOString()} className={className}>
      {formatDate(value, format)}
    </time>
  );
}

/** "10 min", "3 h", "2 d". Full date in the tooltip title. */
export function RelativeTime({
  value,
  now,
  className,
}: {
  value: DateLike;
  now?: Date;
  className?: string;
}) {
  return (
    <time
      dateTime={new Date(value).toISOString()}
      title={formatDate(value, "datetime")}
      className={cn("text-ink-4", className)}
    >
      {formatRelative(value, now)}
    </time>
  );
}
