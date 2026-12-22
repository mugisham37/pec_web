"use client";

import { ArrowDownIcon, CheckIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRWF } from "@/lib/format";
import { listItem } from "@/lib/motion";
import { lineTotals, type LineItem } from "@/lib/money";
import { cn } from "@/lib/utils";

const newLine = (): LineItem => ({
  id: crypto.randomUUID(),
  description: "",
  quantity: 1,
  unitPrice: 0,
  vat: "standard",
});

/** Invoice / quote / requisition lines with live subtotal, VAT 18% and total. */
export function LineItemsEditor({
  items,
  onChange,
  showVat = true,
}: {
  items: LineItem[];
  onChange: (items: LineItem[]) => void;
  showVat?: boolean;
}) {
  const set = (id: string, patch: Partial<LineItem>) =>
    onChange(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  const t = lineTotals(items);
  return (
    <div className="@container flex flex-col gap-3">
      <div className="hidden grid-cols-[1fr_4rem_8rem_5.5rem_7rem_2rem] gap-2 px-1 text-xs font-medium text-ink-4 @xl:grid">
        <span>Description</span>
        <span>Qty</span>
        <span>Unit price</span>
        {showVat ? <span>VAT</span> : <span />}
        <span className="text-right">Amount</span>
        <span />
      </div>
      <AnimatePresence initial={false}>
        {items.map((it, i) => (
          <motion.div
            key={it.id}
            {...listItem}
            className="grid grid-cols-2 gap-2 rounded-[12px] border border-line p-3 @xl:grid-cols-[1fr_4rem_8rem_5.5rem_7rem_2rem] @xl:items-center @xl:border-0 @xl:p-0"
          >
            <Input
              aria-label={`Line ${i + 1} description`}
              placeholder="Description"
              value={it.description}
              onChange={(e) => set(it.id, { description: e.target.value })}
              className="col-span-2 @xl:col-span-1"
            />
            <Input
              aria-label={`Line ${i + 1} quantity`}
              type="number"
              inputMode="decimal"
              min={0}
              value={it.quantity}
              onChange={(e) =>
                set(it.id, {
                  quantity: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
            <MoneyField
              aria-label={`Line ${i + 1} unit price`}
              value={it.unitPrice}
              onChange={(v) => set(it.id, { unitPrice: v ?? 0 })}
            />
            {showVat ? (
              <Select
                value={it.vat}
                onValueChange={(v) => set(it.id, { vat: v as LineItem["vat"] })}
              >
                <SelectTrigger
                  aria-label={`Line ${i + 1} VAT`}
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">18%</SelectItem>
                  <SelectItem value="zero">0%</SelectItem>
                  <SelectItem value="exempt">Exempt</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <span />
            )}
            {it.quantity * it.unitPrice ? (
              <Money
                amount={Math.round(it.quantity * it.unitPrice)}
                className="self-center text-right font-medium"
              />
            ) : (
              <span className="self-center text-right text-ink-5">—</span>
            )}
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove line ${i + 1}`}
              disabled={items.length === 1}
              onClick={() => onChange(items.filter((x) => x.id !== it.id))}
              className="justify-self-end"
            >
              <Trash2Icon />
            </Button>
          </motion.div>
        ))}
      </AnimatePresence>
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => onChange([...items, newLine()])}
      >
        <PlusIcon /> Add line
      </Button>
      <dl className="ml-auto flex w-full max-w-xs flex-col gap-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-ink-3">Subtotal</dt>
          <dd className="tabular-nums">{formatRWF(t.subtotal)}</dd>
        </div>
        {showVat ? (
          <div className="flex justify-between">
            <dt className="text-ink-3">VAT 18%</dt>
            <dd className="tabular-nums">{formatRWF(t.vat)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatRWF(t.total, true)}</dd>
        </div>
      </dl>
    </div>
  );
}
LineItemsEditor.newLine = newLine;

/** Side-by-side options (supplier quotes, plans) with a "best" column highlighted. */
export function ComparisonTable({
  columns,
  rows,
  bestIndex,
  selectedIndex,
  onSelect,
}: {
  columns: { title: ReactNode; subtitle?: ReactNode }[];
  rows: { label: ReactNode; values: ReactNode[] }[];
  bestIndex?: number;
  selectedIndex?: number;
  onSelect?: (i: number) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-xs">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line">
            <th className="w-40" />
            {columns.map((c, i) => (
              <th
                key={i}
                scope="col"
                className={cn(
                  "px-4 py-3 text-left align-bottom",
                  i === bestIndex && "bg-brand-tint",
                )}
              >
                {i === bestIndex ? (
                  <span className="mb-1 block text-[11px] font-semibold tracking-wide text-brand-ink uppercase">
                    Best value
                  </span>
                ) : null}
                <div className="font-semibold">{c.title}</div>
                {c.subtitle ? (
                  <div className="text-xs font-normal text-ink-4">
                    {c.subtitle}
                  </div>
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-divider last:border-0">
              <th
                scope="row"
                className="px-4 py-3 text-left font-normal text-ink-3"
              >
                {r.label}
              </th>
              {r.values.map((v, i) => (
                <td
                  key={i}
                  className={cn(
                    "px-4 py-3 tabular-nums",
                    i === bestIndex && "bg-brand-tint/60",
                  )}
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
          {onSelect ? (
            <tr>
              <td />
              {columns.map((_, i) => (
                <td
                  key={i}
                  className={cn(
                    "px-4 py-3",
                    i === bestIndex && "bg-brand-tint/60",
                  )}
                >
                  <Button
                    size="sm"
                    variant={selectedIndex === i ? "default" : "outline"}
                    onClick={() => onSelect(i)}
                    aria-pressed={selectedIndex === i}
                  >
                    {selectedIndex === i ? (
                      <>
                        <CheckIcon /> Selected
                      </>
                    ) : (
                      "Select"
                    )}
                  </Button>
                </td>
              ))}
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

export type Condition = {
  id: string;
  field: string;
  operator: string;
  value: string;
};
export type FieldOption = {
  value: string;
  label: string;
  operators: { value: string; label: string }[];
};

/** One "If [Amount] [is over] [5,000,000]" row. */
export function ConditionRow({
  condition,
  fields,
  onChange,
  onRemove,
  joiner,
}: {
  condition: Condition;
  fields: FieldOption[];
  onChange: (c: Condition) => void;
  onRemove?: () => void;
  joiner: "If" | "and";
}) {
  const field = fields.find((f) => f.value === condition.field) ?? fields[0];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-8 text-sm font-medium text-ink-3">{joiner}</span>
      <Select
        value={condition.field}
        onValueChange={(v) =>
          onChange({
            ...condition,
            field: v,
            operator:
              fields.find((f) => f.value === v)?.operators[0]?.value ?? "",
          })
        }
      >
        <SelectTrigger aria-label="Field" className="w-44">
          <SelectValue placeholder="Field" />
        </SelectTrigger>
        <SelectContent>
          {fields.map((f) => (
            <SelectItem key={f.value} value={f.value}>
              {f.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={condition.operator}
        onValueChange={(v) => onChange({ ...condition, operator: v })}
      >
        <SelectTrigger aria-label="Operator" className="w-36">
          <SelectValue placeholder="is" />
        </SelectTrigger>
        <SelectContent>
          {field?.operators.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        aria-label="Value"
        value={condition.value}
        onChange={(e) => onChange({ ...condition, value: e.target.value })}
        className="w-44"
      />
      {onRemove ? (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Remove condition"
          onClick={onRemove}
        >
          <Trash2Icon />
        </Button>
      ) : null}
    </div>
  );
}

/** Approval / automation rule: conditions (AND) then numbered steps. */
export function RuleBuilder({
  conditions,
  fields,
  onChange,
  steps,
}: {
  conditions: Condition[];
  fields: FieldOption[];
  onChange: (c: Condition[]) => void;
  /** Usually ApprovalStepCards. */
  steps?: ReactNode;
}) {
  const add = () =>
    onChange([
      ...conditions,
      {
        id: crypto.randomUUID(),
        field: fields[0]?.value ?? "",
        operator: fields[0]?.operators[0]?.value ?? "",
        value: "",
      },
    ]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-card border border-line bg-subtle p-4">
        {conditions.map((c, i) => (
          <ConditionRow
            key={c.id}
            joiner={i === 0 ? "If" : "and"}
            condition={c}
            fields={fields}
            onChange={(n) =>
              onChange(conditions.map((x) => (x.id === c.id ? n : x)))
            }
            onRemove={
              conditions.length > 1
                ? () => onChange(conditions.filter((x) => x.id !== c.id))
                : undefined
            }
          />
        ))}
        <Button
          size="sm"
          variant="ghost"
          className="self-start text-brand-ink"
          onClick={add}
        >
          <PlusIcon /> Add condition
        </Button>
      </div>
      {steps}
    </div>
  );
}

/** Numbered approver steps joined by arrows ("1 Manager → 2 Finance → 3 CEO"). */
export function ApprovalStepCards({
  steps,
  onRemove,
  onAdd,
}: {
  steps: { id: string; approver: ReactNode; detail?: ReactNode }[];
  onRemove?: (id: string) => void;
  onAdd?: () => void;
}) {
  return (
    <ol className="flex flex-col gap-1">
      {steps.map((s, i) => (
        <li key={s.id} className="flex flex-col items-start">
          {i > 0 ? (
            <ArrowDownIcon
              className="my-1 ml-5 size-4 text-ink-5"
              aria-hidden
            />
          ) : null}
          <div className="flex w-full items-center gap-3 rounded-[12px] border border-line bg-surface px-4 py-3">
            <span className="grid size-7 place-items-center rounded-full bg-brand text-xs font-semibold text-white">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{s.approver}</div>
              {s.detail ? (
                <div className="text-xs text-ink-4">{s.detail}</div>
              ) : null}
            </div>
            {onRemove ? (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Remove step"
                onClick={() => onRemove(s.id)}
              >
                <Trash2Icon />
              </Button>
            ) : null}
          </div>
        </li>
      ))}
      {onAdd ? (
        <li className="mt-2">
          <Button size="sm" variant="outline" onClick={onAdd}>
            <PlusIcon /> Add approver
          </Button>
        </li>
      ) : null}
    </ol>
  );
}

export type PaymentMethod = {
  value: string;
  label: string;
  description?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
};

/** Big selectable tiles: MTN MoMo, Airtel Money, Bank, Cash, Card. Keyboard: radio group. */
export function PaymentMethodPicker({
  methods,
  value,
  onChange,
  label = "Payment method",
}: {
  methods: PaymentMethod[];
  value?: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
    >
      {methods.map((m) => {
        const on = m.value === value;
        return (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={m.disabled}
            onClick={() => onChange(m.value)}
            className={cn(
              "flex items-center gap-3 rounded-[14px] border bg-surface p-4 text-left transition-colors disabled:opacity-50",
              on
                ? "border-brand ring-3 ring-brand-ring"
                : "border-line hover:border-line-strong",
            )}
          >
            {m.icon ? (
              <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-subtle [&_svg]:size-5">
                {m.icon}
              </span>
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{m.label}</span>
              {m.description ? (
                <span className="block text-xs text-ink-4">
                  {m.description}
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                "grid size-5 place-items-center rounded-full border-2",
                on ? "border-brand bg-brand text-white" : "border-line-strong",
              )}
            >
              {on ? <CheckIcon className="size-3" strokeWidth={3} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** From-account card above / below the transfer amount (balance before → after). */
export function AccountTransferCard({
  direction,
  name,
  detail,
  balance,
  amount,
  icon,
}: {
  direction: "from" | "to";
  name: ReactNode;
  detail?: ReactNode;
  balance: number;
  amount: number;
  icon?: ReactNode;
}) {
  const after = direction === "from" ? balance - amount : balance + amount;
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-surface shadow-xs p-4">
      {icon ? (
        <span className="grid size-10 place-items-center rounded-[10px] bg-brand-tint text-brand-ink [&_svg]:size-5">
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium text-ink-4 uppercase">
          {direction}
        </div>
        <div className="truncate text-sm font-semibold">{name}</div>
        {detail ? <div className="text-xs text-ink-4">{detail}</div> : null}
      </div>
      <div className="text-right text-sm">
        <div className="text-ink-4 tabular-nums">{formatRWF(balance)}</div>
        <div
          className={cn(
            "font-semibold tabular-nums",
            after < 0
              ? "text-danger"
              : direction === "to"
                ? "text-success"
                : "text-ink",
          )}
        >
          → {formatRWF(after)}
        </div>
      </div>
    </div>
  );
}
