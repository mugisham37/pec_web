"use client";

import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Chip } from "./chip";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboOption = {
  value: string;
  label: string;
  hint?: string;
  leading?: ReactNode;
};

type BaseProps = {
  options: ComboOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  empty?: string;
  /** Adds a "Create …" row that calls this with the typed text. */
  onCreate?: (text: string) => void;
  /** Remote search: called (debounced) with the typed text; `options` are then shown unfiltered. */
  onSearch?: (text: string) => void;
  loading?: boolean;
  id?: string;
  className?: string;
};

function OptionList({
  options,
  isSelected,
  onPick,
  searchPlaceholder,
  empty,
  onCreate,
  onSearch,
  loading,
}: BaseProps & {
  isSelected: (v: string) => boolean;
  onPick: (v: string) => void;
}) {
  const [query, setQuery] = useState("");
  const search = useEffectEvent((text: string) => onSearch?.(text));
  useEffect(() => {
    const t = setTimeout(() => search(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);
  return (
    <Command shouldFilter={!onSearch}>
      <CommandInput
        placeholder={searchPlaceholder ?? "Search…"}
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>{loading ? "Searching…" : (empty ?? "No results.")}</CommandEmpty>
        <CommandGroup>
          {options.map((o) => (
            <CommandItem
              key={o.value}
              value={`${o.label} ${o.hint ?? ""}`}
              onSelect={() => onPick(o.value)}
            >
              {o.leading}
              <div className="min-w-0 flex-1">
                <div className="truncate">{o.label}</div>
                {o.hint ? (
                  <div className="truncate text-xs text-ink-4">{o.hint}</div>
                ) : null}
              </div>
              <CheckIcon
                className={cn(
                  "size-4 text-brand-ink",
                  !isSelected(o.value) && "opacity-0",
                )}
              />
            </CommandItem>
          ))}
          {onCreate && query ? (
            <CommandItem
              value={`create ${query}`}
              onSelect={() => onCreate(query)}
            >
              <PlusIcon /> Create “{query}”
            </CommandItem>
          ) : null}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

/** Searchable single select (customer, supplier, tenant, account pickers). */
export function Combobox({
  value,
  onChange,
  ...props
}: BaseProps & { value?: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  // A remote search can drop the chosen row from `options`; remember it for the trigger label.
  const [picked, setPicked] = useState<ComboOption>();
  const selected = props.options.find((o) => o.value === value) ?? (picked?.value === value ? picked : undefined);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={props.id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between font-normal",
            !selected && "text-ink-5",
            props.className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {selected?.leading}
            {selected?.label ?? props.placeholder ?? "Select…"}
          </span>
          <ChevronsUpDownIcon className="text-ink-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        align="start"
      >
        <OptionList
          {...props}
          onCreate={
            props.onCreate &&
            ((text) => {
              setOpen(false);
              props.onCreate!(text);
            })
          }
          isSelected={(v) => v === value}
          onPick={(v) => {
            setPicked(props.options.find((o) => o.value === v));
            onChange(v);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Multi select shown as removable chips inside the trigger ("is any of", recipients). */
export function MultiSelect({
  value,
  onChange,
  ...props
}: BaseProps & { value: string[]; onChange: (value: string[]) => void }) {
  const toggle = (v: string) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div
          role="combobox"
          tabIndex={0}
          aria-expanded={open}
          aria-controls={listId}
          className={cn(
            "flex min-h-9 w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-control border border-input bg-surface px-2 py-1.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            props.className,
          )}
        >
          {value.length === 0 ? (
            <span className="px-1 text-ink-5">
              {props.placeholder ?? "Select…"}
            </span>
          ) : null}
          {value.map((v) => (
            <Chip key={v} tone="brand" onRemove={() => toggle(v)}>
              {props.options.find((o) => o.value === v)?.label ?? v}
            </Chip>
          ))}
        </div>
      </PopoverTrigger>
      <PopoverContent
        id={listId}
        className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        align="start"
      >
        <OptionList
          {...props}
          isSelected={(v) => value.includes(v)}
          onPick={toggle}
        />
      </PopoverContent>
    </Popover>
  );
}
