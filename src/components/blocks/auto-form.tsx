"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { newKey } from "@/data/http/client";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type FieldSpec = {
  name: string;
  label: string;
  type?: "text" | "email" | "tel" | "number" | "date" | "password" | "textarea" | "select" | "checkbox" | "file";
  options?: readonly (string | { value: string; label: string })[];
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
  /** For `file` fields; images when absent. */
  accept?: string;
};

/** Rwanda mobile numbers, with or without +250. */
export const PHONE_PATTERN = "(\\+250|0)\\s?7\\d{2}\\s?\\d{3}\\s?\\d{3}";

/**
 * A form from a field list, with native validation. `onSubmit` gets the values and an
 * idempotency key that stays the same while the same submission is retried.
 */
export function AutoForm({
  fields,
  submit,
  onSubmit,
  done,
  className,
  children,
}: {
  fields: readonly FieldSpec[];
  submit: string;
  onSubmit: (values: Record<string, string>, key: string) => Promise<unknown>;
  /** Shown instead of the form after success. */
  done?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, setState] = useState<{ busy?: boolean; error?: string; ok?: boolean }>({});
  const key = useRef<string>(null);
  const t = useT();

  async function handle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    setState({ busy: true });
    try {
      await onSubmit(values, (key.current ??= newKey()));
      key.current = null;
      form.reset();
      setState({ ok: true });
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : "Something went wrong. Try again." });
    }
  }

  if (state.ok && done) return <div role="status">{done}</div>;
  return (
    <form onSubmit={handle} onChange={() => (key.current = null)} className={cn("space-y-4", className)}>
      {fields.map((f) => {
        const common = { id: `f-${f.name}`, name: f.name, required: f.required, defaultValue: f.defaultValue, placeholder: f.placeholder };
        if (f.type === "checkbox")
          return (
            <label key={f.name} className="flex items-start gap-2 text-sm text-ink-2">
              <input type="checkbox" name={f.name} value="yes" required={f.required} defaultChecked={f.defaultValue === "yes"} className="mt-0.5 size-4 accent-(--brand)" />
              {t(f.label)}
            </label>
          );
        return (
          <div key={f.name} className="space-y-1.5">
            <label htmlFor={common.id} className="block text-sm font-medium text-ink-2">
              {t(f.label)}
              {f.required ? null : <span className="font-normal text-ink-4"> {t("(optional)")}</span>}
            </label>
            {f.type === "textarea" ? (
              <Textarea {...common} rows={4} />
            ) : f.type === "select" ? (
              <select {...common} defaultValue={f.defaultValue ?? ""} className="h-9 w-full rounded-control border border-input bg-surface px-3 text-base shadow-xs md:text-sm">
                <option value="" disabled={f.required}>
                  {t("Choose…")}
                </option>
                {f.options?.map((o) => {
                  const { value, label } = typeof o === "string" ? { value: o, label: o } : o;
                  return (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  );
                })}
              </select>
            ) : (
              <Input {...common} accept={f.type === "file" ? (f.accept ?? "image/*") : undefined} type={f.type ?? "text"} pattern={f.type === "tel" ? PHONE_PATTERN : undefined} inputMode={f.type === "number" ? "numeric" : undefined} min={f.type === "number" ? 0 : undefined} />
            )}
            {f.hint ? <p className="text-xs text-ink-4">{t(f.hint)}</p> : null}
          </div>
        );
      })}
      {children}
      {state.error ? <Banner tone="danger">{state.error}</Banner> : null}
      {state.ok ? <Banner tone="success">{t("Done.")}</Banner> : null}
      <Button type="submit" size="lg" className="w-full sm:w-auto" loading={state.busy}>
        {t(submit)}
      </Button>
    </form>
  );
}
