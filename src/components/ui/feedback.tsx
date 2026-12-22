import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  InfoIcon,
  OctagonAlertIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "info" | "warning" | "danger" | "success";

const styles: Record<Tone, { box: string; icon: ReactNode }> = {
  info: {
    box: "border-info/20 bg-info-tint text-ink-2",
    icon: <InfoIcon className="size-[18px] text-info" />,
  },
  warning: {
    box: "border-warning/30 bg-warning-soft text-ink-2",
    icon: <AlertTriangleIcon className="size-[18px] text-warning" />,
  },
  danger: {
    box: "border-danger/30 bg-danger-soft text-ink-2",
    icon: <OctagonAlertIcon className="size-[18px] text-danger" />,
  },
  success: {
    box: "border-success/30 bg-success-tint/60 text-ink-2",
    icon: <CheckCircle2Icon className="size-[18px] text-success" />,
  },
};

/** Full-width strip: "Approvers can never approve their own request…", "1 return is late". */
export function Banner({
  tone = "info",
  children,
  action,
  onDismiss,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  const s = styles[tone];
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn(
        "flex items-center gap-3 rounded-[12px] border px-4 py-2.5 text-sm",
        s.box,
        className,
      )}
    >
      <span className="shrink-0">{s.icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {action}
      {onDismiss ? (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="rounded p-1 text-ink-4 hover:bg-black/5"
        >
          <XIcon className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

/** Small tinted note inside a panel or card. */
export function Callout({
  tone = "info",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const s = styles[tone];
  return (
    <div
      className={cn(
        "flex gap-2 rounded-[10px] border px-3 py-2 text-xs",
        s.box,
        className,
      )}
    >
      <span className="mt-px shrink-0 [&_svg]:size-4">{s.icon}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
