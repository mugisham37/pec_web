"use client";

/** S59 step 3 Money: account type tiles, the accounts list and the inline add/edit row. */

import { useOrgDb } from "@/data/api/org-db";
import {
  BanknoteIcon,
  LandmarkIcon,
  PencilIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "lucide-react";
import { useRef, useState } from "react";
import { InlineAddRow } from "@/components/blocks/steps";
import { ActionMenu } from "@/components/ui/action-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Callout } from "@/components/ui/feedback";
import { LockedInput } from "@/components/ui/field-state";
import { FormField } from "@/components/ui/form-field";
import { CountBadge } from "@/components/ui/indicators";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { setupApi } from "@/data/api";
import { accountErrors, type AccountInput } from "@/data/api/setup";
import type { Account } from "@/domain/index";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SetupFrame } from "./setup-frame";

type Kind = "bank" | "mtn" | "airtel" | "cash";
const TYPES: {
  value: Kind;
  label: string;
  icon: typeof LandmarkIcon;
  badge?: string;
  number: string;
  placeholder: string;
}[] = [
  {
    value: "bank",
    label: "Bank account",
    icon: LandmarkIcon,
    number: "Account number",
    placeholder: "000400-0123456-78",
  },
  {
    value: "mtn",
    label: "MTN Mobile Money",
    icon: SmartphoneIcon,
    badge: "MTN MoMo",
    number: "Number or merchant code",
    placeholder: "07X XXX XXXX",
  },
  {
    value: "airtel",
    label: "Airtel Money",
    icon: SmartphoneIcon,
    badge: "Airtel",
    number: "Number or merchant code",
    placeholder: "07X XXX XXXX",
  },
  {
    value: "cash",
    label: "Cash / petty cash",
    icon: BanknoteIcon,
    number: "Location",
    placeholder: "Head office cash box",
  },
];
const toKind = (k: Kind): Account["kind"] =>
  k === "mtn" || k === "airtel" ? "momo" : k;
const fromAccount = (a: Account): Kind =>
  a.kind === "momo"
    ? /airtel/i.test(a.institution + a.name)
      ? "airtel"
      : "mtn"
    : a.kind;
const iconOf = (a: Account) =>
  TYPES.find((t) => t.value === fromAccount(a))!.icon;

const blank = (kind: Kind) => ({
  kind,
  name: "",
  number: "",
  opening: null as number | null,
  overdrawn: false,
});

export function MoneyStep() {
  const db = useOrgDb();
  const accounts = db.accounts;
  const booksStart = db.company.booksStart ?? "";
  const [form, setForm] = useState(blank("bank"));
  const [editing, setEditing] = useState<string>();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const type = TYPES.find((t) => t.value === form.kind)!;
  const input: AccountInput = {
    kind: toKind(form.kind),
    name: form.name,
    number: form.number,
    institution:
      form.kind === "mtn"
        ? "MTN Rwanda"
        : form.kind === "airtel"
          ? "Airtel Rwanda"
          : undefined,
    openingBalance: form.opening ?? 0,
    overdrawn: form.overdrawn,
  };
  const allErrors = accountErrors(input, accounts, editing);
  const errors = tried ? allErrors : {};
  const total = accounts.reduce((s, a) => s + a.openingBalance, 0);

  const pick = (k: Kind) => {
    setForm((f) => ({ ...f, kind: k }));
    requestAnimationFrame(() => nameRef.current?.focus());
  };
  const add = async () => {
    setTried(true);
    if (Object.keys(allErrors).length) return;
    setBusy(true);
    try {
      const a = await setupApi.saveAccount(input, editing);
      notify.success(`${a.name} ${editing ? "saved" : "added"}`);
      setForm(blank(form.kind));
      setEditing(undefined);
      setTried(false);
    } catch (e) {
      notify.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const edit = (a: Account) => {
    setEditing(a.id);
    setForm({
      kind: fromAccount(a),
      name: a.name,
      number: a.numberMasked,
      opening: a.openingBalance,
      overdrawn: a.openingBalance < 0,
    });
    requestAnimationFrame(() => nameRef.current?.focus());
  };
  const remove = async (a: Account) => {
    try {
      const gone = await setupApi.removeAccount(a.id);
      toastUndo(`${a.name} removed`, () => setupApi.restoreAccount(gone));
    } catch (e) {
      notify.error(errorText(e));
    }
  };

  return (
    <SetupFrame
      step="money"
      title="Where does your money live?"
      description="Add the accounts PEC should track. You can connect bank feeds later."
      onContinue={async () =>
        accounts.length
          ? undefined
          : (notify.info(
              "No accounts yet",
              "Add one, or skip this step for now.",
            ),
            false)
      }
      continueLabel={accounts.length ? undefined : "Add an account first"}
      busy={busy}
      summary={`${accounts.length} account${accounts.length === 1 ? "" : "s"} · ${formatRWF(total)} RWF opening`}
    >
      <div
        role="radiogroup"
        aria-label="Account type"
        className="grid grid-cols-2 gap-2 sm:gap-3"
      >
        {TYPES.map((t) => {
          const on = form.kind === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(t.value)}
              className={cn(
                "flex min-h-14 items-center gap-2 rounded-card border bg-surface px-3 text-left text-sm font-medium sm:gap-3 sm:px-4 sm:text-base shadow-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand-ring",
                on
                  ? "border-brand bg-brand-tint/50 text-brand-ink"
                  : "border-line hover:border-line-strong",
              )}
            >
              <t.icon aria-hidden className="size-5 shrink-0 text-ink-3" />
              <span className="flex-1">{t.label}</span>
              {t.badge ? (
                <Badge variant="outline" className="max-sm:hidden">
                  <span
                    aria-hidden
                    className="size-1.5 rounded-full bg-brand"
                  />
                  {t.badge}
                </Badge>
              ) : null}
            </button>
          );
        })}
      </div>

      <section
        aria-labelledby="su-acc"
        className="overflow-hidden rounded-card border border-line bg-surface shadow-xs"
      >
        <header className="flex items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-3">
          <h2 id="su-acc" className="font-semibold">
            Your accounts
          </h2>
          <span className="flex items-center gap-1.5 text-sm text-ink-4">
            <CountBadge count={accounts.length} tone="neutral" /> added
          </span>
        </header>
        {accounts.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-4">
            No accounts yet. Pick a type above to add one.
          </p>
        ) : (
          <ul className="divide-y divide-divider">
            {accounts.map((a) => {
              const Icon = iconOf(a);
              return (
                <li
                  key={a.id}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3",
                    editing === a.id && "bg-brand-tint/40",
                  )}
                >
                  <Icon aria-hidden className="size-5 shrink-0 text-ink-3" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.name}</span>
                    <span className="block truncate font-mono text-xs text-ink-4">
                      {a.numberMasked}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-xs text-ink-4">Opening</span>
                    <span className="block font-semibold tabular-nums">
                      {formatRWF(a.openingBalance)} RWF
                    </span>
                  </span>
                  <span className="flex items-center max-sm:hidden">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${a.name}`}
                          onClick={() => edit(a)}
                        >
                          <PencilIcon />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Edit</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${a.name}`}
                          onClick={() => remove(a)}
                        >
                          <Trash2Icon />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Remove</TooltipContent>
                    </Tooltip>
                  </span>
                  <span className="sm:hidden">
                    <ActionMenu
                      label={`Actions for ${a.name}`}
                      items={[
                        {
                          label: "Edit",
                          icon: <PencilIcon />,
                          onSelect: () => edit(a),
                        },
                        {
                          label: "Remove",
                          icon: <Trash2Icon />,
                          danger: true,
                          onSelect: () => void remove(a),
                        },
                      ]}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <InlineAddRow
        onAdd={add}
        canAdd={!busy && !!form.name.trim()}
        addLabel={editing ? "Save" : "Add"}
        label={editing ? "Edit account" : "Add an account"}
      >
        <FormField label="Account name" htmlFor="su-an" error={errors.name}>
          <Input
            ref={nameRef}
            id="su-an"
            value={form.name}
            placeholder={type.label}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </FormField>
        <FormField label={type.number} htmlFor="su-num" error={errors.number}>
          <Input
            id="su-num"
            value={form.number}
            placeholder={type.placeholder}
            onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
          />
        </FormField>
        <FormField
          label="Opening balance"
          htmlFor="su-ob"
          error={errors.openingBalance}
        >
          <MoneyField
            id="su-ob"
            value={form.opening}
            onChange={(n) => setForm((f) => ({ ...f, opening: n }))}
          />
        </FormField>
        <FormField label="As of" htmlFor="su-asof">
          <LockedInput
            id="su-asof"
            value={
              booksStart ? formatDate(booksStart, "medium") : "Set in step 1"
            }
            why="Your books start date"
          />
        </FormField>
      </InlineAddRow>
      {form.kind === "bank" && (form.opening ?? 0) < 0 ? (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox
            checked={form.overdrawn}
            onCheckedChange={(c) =>
              setForm((f) => ({ ...f, overdrawn: c === true }))
            }
          />
          This account is overdrawn
        </label>
      ) : null}
      {editing ? (
        <Button
          variant="ghost"
          className="self-start"
          onClick={() => (
            setEditing(undefined),
            setForm(blank(form.kind)),
            setTried(false)
          )}
        >
          Cancel editing
        </Button>
      ) : null}

      <Callout tone="info">
        Opening balances are as of the day your books start
        {booksStart ? `: ${formatDate(booksStart, "medium")}` : ""}. They post
        once to &lsquo;Opening balance equity&rsquo;.
      </Callout>
    </SetupFrame>
  );
}
