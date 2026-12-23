"use client";

import { OfflineNote } from "@/components/blocks/states";
import {
  ArrowLeftIcon,
  CheckIcon,
  CircleIcon,
  ShieldCheckIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/ui/identity";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PasswordRule } from "@/data/auth";
import { useOnline } from "@/hooks/use-online";
import { cn } from "@/lib/utils";

const LOCALES = [
  { value: "en", label: "EN", name: "English" },
  { value: "fr", label: "FR", name: "Français (coming soon)" },
  { value: "rw", label: "RW", name: "Kinyarwanda (coming soon)" },
];

/** Language picker. shortcut: English only until translations exist; the choice is kept in the `pec-locale` cookie. */
function LanguageSelect() {
  return (
    <Select
      defaultValue="en"
      onValueChange={(v) => {
        document.cookie = `pec-locale=${v}; path=/; max-age=31536000; samesite=lax`;
      }}
    >
      <SelectTrigger size="sm" aria-label="Language" className="w-auto">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {LOCALES.map((l) => (
          <SelectItem key={l.value} value={l.value} disabled={l.value !== "en"}>
            {l.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Top row of every auth card: logo + language (S01) or Back + logo (S02–S04). */
export function AuthHeader({
  back,
}: {
  back?: { href: string; label: string; onClick?: () => void };
}) {
  return (
    <div className="mb-8 flex items-center justify-between gap-3">
      {back ? (
        <Link
          href={back.href}
          onClick={back.onClick}
          className="-ml-1 inline-flex items-center gap-1.5 rounded-control px-1 py-1 text-sm text-ink-3 hover:text-ink"
        >
          <ArrowLeftIcon className="size-4" aria-hidden /> {back.label}
        </Link>
      ) : (
        <Logo />
      )}
      {back ? <Logo /> : <LanguageSelect />}
    </div>
  );
}

/** Round icon tile above the title (S02 phone-shield, S03 key, S04 lock). */
export function AuthIconTile({
  icon: Icon,
  tone = "brand",
}: {
  icon: LucideIcon;
  tone?: "brand" | "success";
}) {
  return (
    <span
      className={cn(
        "mb-5 grid size-12 place-items-center rounded-full border",
        tone === "brand"
          ? "border-brand/20 bg-brand-tint text-brand-ink"
          : "border-success/25 bg-success-tint text-success",
      )}
    >
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

export function AuthTitle({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6">
      {eyebrow ? <p className="mb-1 text-sm text-ink-4">{eyebrow}</p> : null}
      <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-balance text-ink sm:text-[30px]">
        {title}
      </h1>
      {children ? <p className="mt-2 text-sm text-ink-3">{children}</p> : null}
    </div>
  );
}

export function SecurityNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs text-ink-4">
      <ShieldCheckIcon
        className="mt-px size-4 shrink-0 text-success"
        aria-hidden
      />
      {children}
    </p>
  );
}

/** "Contact your administrator". Before sign-in the server doesn't say who the admin is, so it's plain text. */
export function ContactAdmin({ children = "Contact your administrator" }: { children?: ReactNode }) {
  return <span className="font-medium">{children}</span>;
}

/** Offline banner shared by every auth form; forms disable submit while it shows. */
export function OfflineNotice() {
  const online = useOnline();
  return online ? null : (
    <OfflineNote className="mb-4">
      You&apos;re offline. Connect to the internet to continue.
    </OfflineNote>
  );
}

/** S04 live password rules (icon + word, not colour alone). */
export function PasswordRules({ rules }: { rules: PasswordRule[] }) {
  return (
    <ul className="grid gap-1.5 text-xs" aria-label="Password rules">
      {rules.map((r) => (
        <li
          key={r.id}
          className={cn(
            "flex items-center gap-2",
            r.ok ? "text-success" : "text-ink-4",
          )}
        >
          {r.ok ? (
            <CheckIcon className="size-3.5" aria-hidden />
          ) : (
            <CircleIcon className="size-3.5" aria-hidden />
          )}
          <span>
            {r.label}
            <span className="sr-only">
              {r.ok ? " (met)" : " (not met yet)"}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "mm:ss" left until `until` (ms), ticking every second; 0 when passed. */
export function useCountdown(until: number | undefined) {
  const [nowMs, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  const left = until ? Math.max(0, Math.ceil((until - nowMs) / 1000)) : 0;
  return {
    left,
    label: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`,
  };
}
