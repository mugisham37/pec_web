"use client";

import { useId } from "react";
import { formatCompactRWF, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "./input-group";

type MoneyFieldProps = {
  value: number | null;
  onChange: (value: number | null) => void;
  id?: string;
  /** Quick amount chips under the input. */
  quickAmounts?: number[];
  /** Adds a "Max" chip that sets this amount. */
  max?: number;
  /** Big centred amount (transfer / payment modals). */
  size?: "md" | "xl";
  disabled?: boolean;
  placeholder?: string;
  "aria-invalid"?: boolean;
};

/** Whole-RWF amount input: typing "1850000" shows "1,850,000". Digits only. */
export function MoneyField({
  value,
  onChange,
  id,
  quickAmounts,
  max,
  size = "md",
  disabled,
  placeholder = "0",
  ...aria
}: MoneyFieldProps) {
  const autoId = useId();
  const chips = [...(quickAmounts ?? []), ...(max !== undefined ? [max] : [])];
  return (
    <div className="flex flex-col gap-2">
      <InputGroup className={cn(size === "xl" && "h-16")}>
        <InputGroupInput
          id={id ?? autoId}
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={aria["aria-invalid"]}
          value={value === null ? "" : formatRWF(value)}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits ? Number(digits) : null);
          }}
          className={cn(
            "text-right tabular-nums",
            size === "xl" && "text-center text-[40px] font-semibold",
          )}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText className="text-ink-4">RWF</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      {chips.length ? (
        <div className="flex flex-wrap justify-center gap-2">
          {chips.map((amt, i) => {
            const isMax = max !== undefined && i === chips.length - 1;
            const active = value === amt;
            return (
              <button
                key={`${amt}-${i}`}
                type="button"
                disabled={disabled}
                onClick={() => onChange(amt)}
                className={cn(
                  "h-8 rounded-full border px-3 text-[13px] font-medium tabular-nums transition-colors",
                  active
                    ? "border-brand bg-brand text-white"
                    : "border-line bg-surface text-ink-2 hover:bg-subtle",
                )}
              >
                {isMax ? "Max" : formatCompactRWF(amt)}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
