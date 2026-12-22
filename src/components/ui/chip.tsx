import { XIcon } from "lucide-react";
import type { ComponentProps } from "react";
import type { Department, StatusTone } from "@/lib/tones";
import { departments } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { Badge } from "./badge";

type ChipProps = Omit<ComponentProps<typeof Badge>, "variant"> & {
  tone?: StatusTone | Department | "outline";
  /** Leading coloured dot. */
  dot?: boolean;
  /** Trailing count, e.g. "Pending 1". */
  count?: number;
  onRemove?: () => void;
};

/** Status / department / filter chip (22 px pill). Built on shadcn Badge. */
export function Chip({
  tone = "neutral",
  dot,
  count,
  onRemove,
  children,
  className,
  ...props
}: ChipProps) {
  return (
    <Badge variant={tone} className={cn("gap-1.5", className)} {...props}>
      {dot ? (
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
      ) : null}
      {children}
      {count !== undefined ? (
        <span className="tabular-nums opacity-70">{count}</span>
      ) : null}
      {onRemove ? (
        <button
          type="button"
          aria-label="Remove"
          onClick={onRemove}
          className="-mr-1 rounded-full p-0.5 hover:bg-black/5"
        >
          <XIcon className="size-3" />
        </button>
      ) : null}
    </Badge>
  );
}

/** Department chip with its canonical label. */
export function DepartmentChip({
  department,
  className,
}: {
  department: Department;
  className?: string;
}) {
  return (
    <Chip tone={department} className={className}>
      {departments[department].label}
    </Chip>
  );
}
