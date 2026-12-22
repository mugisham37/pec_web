"use client";

import { CheckIcon, EyeIcon, EyeOffIcon } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group";

export const passwordRules = [
  { label: "At least 10 characters", test: (v: string) => v.length >= 10 },
  {
    label: "Upper and lower case letters",
    test: (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v),
  },
  { label: "A number", test: (v: string) => /\d/.test(v) },
  { label: "A symbol", test: (v: string) => /[^A-Za-z0-9]/.test(v) },
] as const;

/** 0–4: how many rules pass. */
export const passwordScore = (v: string) =>
  passwordRules.filter((r) => r.test(v)).length;

type PasswordFieldProps = Omit<
  ComponentProps<typeof InputGroupInput>,
  "type"
> & {
  /** Show strength meter + rules (set new password, S04). */
  showStrength?: boolean;
};

export function PasswordField({
  showStrength,
  value,
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const v = String(value ?? "");
  const score = passwordScore(v);
  const meterTone = [
    "bg-line",
    "bg-danger",
    "bg-warning",
    "bg-info",
    "bg-success",
  ][score];
  return (
    <div className="flex flex-col gap-2">
      <InputGroup>
        <InputGroupInput
          type={visible ? "text" : "password"}
          value={value}
          {...props}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible((x) => !x)}
          >
            {visible ? <EyeOffIcon /> : <EyeIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {showStrength ? (
        <>
          <div className="grid grid-cols-4 gap-1" aria-hidden>
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={cn(
                  "h-1 rounded-full",
                  i <= score ? meterTone : "bg-line",
                )}
              />
            ))}
          </div>
          <ul className="grid gap-1 text-xs">
            {passwordRules.map((r) => {
              const ok = r.test(v);
              return (
                <li
                  key={r.label}
                  className={cn(
                    "flex items-center gap-1.5",
                    ok ? "text-success" : "text-ink-4",
                  )}
                >
                  <CheckIcon className={cn("size-3.5", !ok && "opacity-30")} />
                  {r.label}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
