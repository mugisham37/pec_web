"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { formatRWF, formatSignedRWF } from "@/lib/format";
import { cn } from "@/lib/utils";

type MoneyProps = {
  amount: number;
  /** Append " RWF". */
  unit?: boolean;
  /** +850,000 green / −352,000 red. */
  signed?: boolean;
  /** Colour negative amounts red even when not signed. */
  negativeRed?: boolean;
  className?: string;
};

/** Every money value in PEC goes through this: tabular, right-aligned by the parent, RWF. */
export function Money({
  amount,
  unit,
  signed,
  negativeRed,
  className,
}: MoneyProps) {
  const text = signed ? formatSignedRWF(amount) : formatRWF(amount);
  const tone =
    signed && amount > 0
      ? "text-success"
      : (signed || negativeRed) && amount < 0
        ? "text-danger"
        : undefined;
  return (
    <span className={cn("tabular-nums", tone, className)}>
      {text}
      {unit ? " RWF" : null}
    </span>
  );
}

/** Reference like REQ-2026-0066 / TIN / hash, in mono, with optional copy button. */
export function MonoRef({
  value,
  copy,
  className,
}: {
  value: string;
  copy?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-[0.92em]",
        className,
      )}
    >
      {value}
      {copy ? (
        <button
          type="button"
          aria-label={`Copy ${value}`}
          className="rounded p-0.5 text-ink-5 hover:bg-subtle hover:text-ink-3"
          onClick={() => {
            void navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
        >
          {copied ? (
            <CheckIcon className="size-3.5 text-success" />
          ) : (
            <CopyIcon className="size-3.5" />
          )}
        </button>
      ) : null}
    </span>
  );
}
