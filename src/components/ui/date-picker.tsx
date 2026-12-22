"use client";

import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type DatePickerProps = {
  value?: Date;
  onChange: (date: Date | undefined) => void;
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  /** Earliest / latest pickable day (inclusive). */
  min?: Date;
  max?: Date;
};

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  id,
  disabled,
  className,
  min,
  max,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full justify-start font-normal",
            !value && "text-ink-5",
            className,
          )}
        >
          <CalendarIcon className="text-ink-4" />
          {value ? formatDate(value, "medium") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(d) => {
            onChange(d);
            setOpen(false);
          }}
          weekStartsOn={1}
          defaultMonth={value ?? min}
          disabled={[...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])]}
        />
      </PopoverContent>
    </Popover>
  );
}

export type RangePreset = { label: string; range: () => DateRange };

/** Date range with presets ("This month", "Last 30 days"). */
export function DateRangePicker({
  value,
  onChange,
  presets = [],
  placeholder = "Pick dates",
  className,
}: {
  value?: DateRange;
  onChange: (range: DateRange | undefined) => void;
  presets?: RangePreset[];
  placeholder?: string;
  className?: string;
}) {
  const label = value?.from
    ? value.to
      ? `${formatDate(value.from)} – ${formatDate(value.to)}`
      : formatDate(value.from)
    : placeholder;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "justify-start font-normal",
            !value?.from && "text-ink-5",
            className,
          )}
        >
          <CalendarIcon className="text-ink-4" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="flex w-auto gap-2 p-2" align="start">
        {presets.length ? (
          <div className="flex min-w-32 flex-col gap-1 border-r border-line pr-2">
            {presets.map((p) => (
              <Button
                key={p.label}
                variant="ghost"
                size="sm"
                className="justify-start"
                onClick={() => onChange(p.range())}
              >
                {p.label}
              </Button>
            ))}
          </div>
        ) : null}
        <Calendar
          mode="range"
          selected={value}
          onSelect={onChange}
          numberOfMonths={2}
          weekStartsOn={1}
        />
      </PopoverContent>
    </Popover>
  );
}

/** DatePicker over "YYYY-MM-DD" strings (how records store dates). */
export function IsoDatePicker({
  value,
  onChange,
  min,
  max,
  ...rest
}: Omit<DatePickerProps, "value" | "onChange" | "min" | "max"> & {
  value?: string;
  onChange: (date: string) => void;
  /** "YYYY-MM-DD", inclusive. */
  min?: string;
  max?: string;
}) {
  const day = (iso?: string) => (iso ? new Date(`${iso}T12:00:00`) : undefined);
  return (
    <DatePicker
      {...rest}
      min={min ? new Date(`${min}T00:00:00`) : undefined}
      max={day(max)}
      value={value ? new Date(`${value}T12:00:00`) : undefined}
      onChange={(d) => onChange(d ? format(d, "yyyy-MM-dd") : "")}
    />
  );
}
