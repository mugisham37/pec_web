import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ConfidenceTag } from "./indicators";
import { Field, FieldDescription, FieldError, FieldLabel } from "./field";

type FormFieldProps = {
  label: ReactNode;
  htmlFor?: string;
  required?: boolean;
  helper?: ReactNode;
  error?: string;
  /** Value was read by PEC (OCR / import): shows a small "auto" tag. */
  auto?: boolean;
  /** Low-confidence auto value: amber border and helper ("please confirm"). */
  lowConfidence?: boolean;
  /** Right side of the label row, e.g. "40/80". */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Label + control + helper/error. Every form control in PEC is wrapped in this. */
export function FormField({
  label,
  htmlFor,
  required,
  helper,
  error,
  auto,
  lowConfidence,
  aside,
  className,
  children,
}: FormFieldProps) {
  return (
    <Field
      data-invalid={error ? true : undefined}
      className={cn(
        lowConfidence && "[&_input]:border-warning [&_input]:bg-warning-soft",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <FieldLabel
          htmlFor={htmlFor}
          className="text-[13px] font-medium text-ink-2"
        >
          {label}
          {required ? (
            <span className="text-danger" aria-hidden>
              {" "}
              *
            </span>
          ) : null}
          {auto ? <ConfidenceTag /> : null}
        </FieldLabel>
        {aside ? (
          <span className="text-xs text-ink-5 tabular-nums">{aside}</span>
        ) : null}
      </div>
      {children}
      {error ? (
        <FieldError>{error}</FieldError>
      ) : helper ? (
        <FieldDescription
          className={cn("text-xs", lowConfidence && "text-warning")}
        >
          {helper}
        </FieldDescription>
      ) : null}
    </Field>
  );
}
