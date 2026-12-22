"use client";

import {
  CalendarClockIcon,
  CheckIcon,
  ImageIcon,
  LaptopIcon,
  LoaderCircleIcon,
  LogOutIcon,
  MonitorIcon,
  SmartphoneIcon,
  TabletIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Dot } from "@/components/ui/indicators";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { activeHref } from "@/lib/nav";
import {
  formatDocNumber,
  patternTokens,
  type NumberPattern,
} from "@/lib/number-pattern";
import { guardPanel, hasPanelGuard } from "@/lib/panel-guard";
import { cn } from "@/lib/utils";

/* ───────────────────────── Nav ───────────────────────── */

export type SettingsNavEntry = {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Live sub-line: "18 people", "VAT 18%, PAYE…". */
  hint?: ReactNode;
  /** Trailing badge ("2 connected", "Set"). */
  badge?: ReactNode;
};
export type SettingsNavGroup = { title: string; items: SettingsNavEntry[] };

/** Link that asks "Discard changes?" first when a dirty form is registered (panel-guard). */
function useGuardedNav() {
  const router = useRouter();
  return (href: string) => (e: MouseEvent) => {
    if (!hasPanelGuard() || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    guardPanel(() => router.push(href));
  };
}

/** One index row: icon, label, live hint, badge; active = brand tint + 3px bar. */
export function SettingsNavItem({
  href,
  icon: Icon,
  label,
  hint,
  badge,
  active,
  onClick,
}: SettingsNavEntry & {
  active?: boolean;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-11 items-start gap-3 rounded-control px-3 py-2 text-sm outline-none transition-colors hover:bg-subtle focus-visible:ring-3 focus-visible:ring-brand-ring",
        active &&
          "bg-brand-tint hover:bg-brand-tint before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-brand",
      )}
    >
      {Icon ? (
        <Icon
          aria-hidden
          className={cn(
            "mt-0.5 size-4 shrink-0",
            active ? "text-brand-ink" : "text-ink-4",
          )}
        />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "truncate",
            active ? "font-medium text-brand-ink" : "text-ink-2",
          )}
        >
          {label}
        </span>
        {hint ? (
          <span className="truncate text-xs text-ink-4">{hint}</span>
        ) : null}
      </span>
      {badge ? <span className="shrink-0 self-center">{badge}</span> : null}
    </Link>
  );
}

/** Phone/tablet stand-in for an index: one Select of every page, grouped. */
function NavSelect({
  groups,
  active,
  label,
}: {
  groups: SettingsNavGroup[];
  active?: string;
  label: string;
}) {
  const router = useRouter();
  return (
    <Select
      value={active}
      onValueChange={(href) => guardPanel(() => router.push(href))}
    >
      <SelectTrigger aria-label={label} className="h-11 w-full bg-surface">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {groups.map((g) => (
          <SelectGroup key={g.title}>
            {g.title ? <SelectLabel>{g.title}</SelectLabel> : null}
            {g.items.map((i) => (
              <SelectItem key={i.href} value={i.href} className="min-h-10">
                {i.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

function useActive(groups: SettingsNavGroup[], forced?: string) {
  const pathname = usePathname();
  return (
    forced ??
    activeHref(
      pathname,
      groups.flatMap((g) => g.items.map((i) => i.href)),
    )
  );
}

function NavGroups({
  groups,
  active,
  label,
}: {
  groups: SettingsNavGroup[];
  active?: string;
  label: string;
}) {
  const guarded = useGuardedNav();
  return (
    <nav aria-label={label} className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.title || "_"}>
          {g.title ? (
            <h3 className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-ink-4 uppercase">
              {g.title}
            </h3>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((i) => (
              <li key={i.href}>
                <SettingsNavItem
                  {...i}
                  active={i.href === active}
                  onClick={guarded(i.href)}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Grouped settings index (COMPANY / MONEY / WORKFLOW / PEOPLE / DATA). Card at lg+, a Select below. */
export function SettingsNav({
  groups,
  activeHref: forced,
  label = "Settings",
  className,
}: {
  groups: SettingsNavGroup[];
  /** Defaults to the best match for the current path. */
  activeHref?: string;
  label?: string;
  className?: string;
}) {
  const active = useActive(groups, forced);
  return (
    <div className={className}>
      <div className="lg:hidden">
        <NavSelect groups={groups} active={active} label={label} />
      </div>
      <div className="hidden rounded-card border border-line bg-surface p-2 shadow-xs lg:block">
        <NavGroups groups={groups} active={active} label={label} />
      </div>
    </div>
  );
}

export type ProfilePerson = {
  name: string;
  role: string;
  department?: string;
  email?: string;
  away?: ReactNode;
};

/** Profile index: identity header (avatar, name, role · dept, email) over the page list. Compact row + Select below lg. */
export function ProfileNav({
  person,
  items,
  activeHref: forced,
  className,
}: {
  person: ProfilePerson;
  items: SettingsNavEntry[];
  activeHref?: string;
  className?: string;
}) {
  const groups = [{ title: "", items }];
  const active = useActive(groups, forced);
  const sub = [person.role, person.department].filter(Boolean).join(" · ");
  return (
    <div className={className}>
      <div className="flex flex-col gap-3 lg:hidden">
        <div className="flex items-center gap-3">
          <PersonAvatar name={person.name} size="lg" />
          <div className="min-w-0">
            <div className="truncate font-semibold">{person.name}</div>
            <div className="truncate text-sm text-ink-4">{sub}</div>
          </div>
          {person.away ? (
            <span className="ml-auto shrink-0">{person.away}</span>
          ) : null}
        </div>
        <NavSelect groups={groups} active={active} label="Profile" />
      </div>
      <div className="hidden rounded-card border border-line bg-surface p-2 shadow-xs lg:block">
        <div className="flex flex-col items-center gap-1 border-b border-divider px-3 pt-5 pb-5 text-center">
          <PersonAvatar name={person.name} size="lg" className="mb-2 size-20 *:text-2xl!" />
          <div className="text-[17px] font-semibold text-balance">
            {person.name}
          </div>
          <div className="text-sm text-ink-3">{sub}</div>
          {person.email ? (
            <div className="text-xs break-all text-ink-4">{person.email}</div>
          ) : null}
          {person.away ? <div className="mt-1">{person.away}</div> : null}
        </div>
        <div className="pt-2">
          <NavGroups groups={groups} active={active} label="Profile" />
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Rows & fields ───────────────────────── */

/** "Password · changed 42 days ago ............ [Change password]". Action drops under the text on narrow cards. */
export function SettingRow({
  icon,
  title,
  meta,
  status,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 py-3 not-last:border-b not-last:border-divider",
        className,
      )}
    >
      {icon ? (
        <span className="text-ink-3 [&_svg]:size-[18px]">{icon}</span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium text-ink">{title}</span>
        {meta ? (
          <span className="text-ink-4">
            <span aria-hidden>· </span>
            {meta}
          </span>
        ) : null}
        {status}
      </div>
      {action ? (
        <div className="shrink-0 max-sm:w-full max-sm:pl-[30px] max-sm:[&>*]:min-h-11">
          {action}
        </div>
      ) : null}
    </div>
  );
}

export type VerifyStatus = "idle" | "checking" | "verified" | "failed";

/** Input that is checked against an outside register (TIN at RRA): idle · checking · verified · failed. */
export function VerifiedField({
  status,
  verifiedLabel = "Verified with RRA",
  failedLabel = "Not found at RRA",
  className,
  ...input
}: Omit<ComponentProps<"input">, "size"> & {
  status: VerifyStatus;
  verifiedLabel?: string;
  failedLabel?: string;
}) {
  const statusId = useId();
  return (
    <InputGroup className={cn("h-11 md:h-9", className)}>
      <InputGroupInput
        {...input}
        aria-describedby={statusId}
        aria-invalid={
          status === "failed" || input["aria-invalid"] ? true : undefined
        }
      />
      <InputGroupAddon align="inline-end">
        <span id={statusId} aria-live="polite" className="inline-flex">
          {status === "checking" ? (
            <span className="inline-flex items-center gap-1 text-xs text-ink-4">
              <LoaderCircleIcon
                aria-hidden
                className="size-3.5 animate-spin motion-reduce:animate-none"
              />{" "}
              Checking…
            </span>
          ) : status === "verified" ? (
            <span className="inline-flex h-[22px] items-center gap-1 rounded-[6px] bg-success-tint px-2 text-xs font-medium text-success">
              <CheckIcon aria-hidden className="size-3" strokeWidth={3} />{" "}
              {verifiedLabel}
            </span>
          ) : status === "failed" ? (
            <span className="inline-flex h-[22px] items-center gap-1 rounded-[6px] bg-warning-tint px-2 text-xs font-medium text-warning">
              <TriangleAlertIcon aria-hidden className="size-3" /> {failedLabel}
            </span>
          ) : null}
        </span>
      </InputGroupAddon>
    </InputGroup>
  );
}

/** Logo square + Replace/Upload + Remove, "SVG, PNG or JPG, max 1MB". The caller owns the preview URL. */
export function LogoUploader({
  src,
  onChange,
  onReject,
  maxBytes = 1024 * 1024,
  accept = "image/svg+xml,image/png,image/jpeg",
  hint = "SVG, PNG or JPG, max 1MB",
  disabled,
  className,
}: {
  src?: string;
  onChange: (file: File | null) => void;
  onReject?: (reason: string) => void;
  maxBytes?: number;
  accept?: string;
  hint?: string;
  disabled?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const pick = (f?: File) => {
    if (!f) return;
    if (!accept.split(",").some((a) => f.type === a.trim()))
      onReject?.("Logo must be SVG, PNG or JPG");
    else if (f.size > maxBytes)
      onReject?.(`Logo must be under ${Math.round(maxBytes / 1024 / 1024)} MB`);
    else onChange(f);
  };
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-card border border-line bg-subtle">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
          <img
            src={src}
            alt="Company logo"
            className="size-full object-contain p-1.5"
          />
        ) : (
          <ImageIcon aria-hidden className="size-6 text-ink-5" />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap gap-2 [&>button]:max-md:h-11">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            aria-describedby={hintId}
            onClick={() => input.current?.click()}
          >
            {src ? "Replace" : "Upload logo"}
          </Button>
          {src ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => onChange(null)}
            >
              Remove
            </Button>
          ) : null}
        </div>
        <p id={hintId} className="text-xs text-ink-4">
          {hint}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

const tokenTone = {
  prefix: "bg-brand-tint text-brand-ink",
  sep: "text-ink-4",
  year: "bg-info-tint text-info",
  seq: "bg-neutral-tint text-ink-2",
} as const;

/** Pattern tokens → live example: [INV] - [YYYY] - [0000] → INV-2026-0119. */
export function NumberPatternPreview({
  pattern,
  next,
  year,
  className,
}: {
  pattern: NumberPattern;
  next: number;
  year: number;
  className?: string;
}) {
  const tokens = patternTokens(pattern, next, year);
  return (
    <div
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", className)}
    >
      <span
        aria-hidden
        className="flex flex-wrap items-center gap-0.5 font-mono text-xs"
      >
        {tokens.map((t, i) => (
          <span
            key={i}
            className={cn("rounded-[5px] px-1.5 py-0.5", tokenTone[t.kind])}
          >
            {t.text}
          </span>
        ))}
      </span>
      <span className="text-xs text-ink-4">
        Next:{" "}
        <span className="font-mono text-[13px] font-semibold text-ink tabular-nums">
          {formatDocNumber(pattern, next, year)}
        </span>
      </span>
    </div>
  );
}

/** From / To dates ("YYYY-MM-DD") with the "End date must be after start" rule built in. */
export function DateRangeField({
  from,
  to,
  onChange,
  min,
  fromLabel = "From",
  toLabel = "To",
  error,
  required,
  className,
}: {
  from?: string;
  to?: string;
  onChange: (range: { from?: string; to?: string }) => void;
  /** Earliest pickable day, inclusive. */
  min?: string;
  fromLabel?: string;
  toLabel?: string;
  /** Extra error shown under To (e.g. "Pick a date after today"). */
  error?: string;
  required?: boolean;
  className?: string;
}) {
  const id = useId();
  const order =
    from && to && to < from ? "End date must be after start" : undefined;
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3",
        className,
      )}
    >
      <FormField label={fromLabel} htmlFor={`${id}-from`} required={required}>
        <IsoDatePicker
          id={`${id}-from`}
          value={from}
          min={min}
          onChange={(d) => onChange({ from: d || undefined, to })}
          className="h-11 w-full md:h-9"
        />
      </FormField>
      <FormField
        label={toLabel}
        htmlFor={`${id}-to`}
        required={required}
        error={order ?? error}
      >
        <IsoDatePicker
          id={`${id}-to`}
          value={to}
          min={from ?? min}
          onChange={(d) => onChange({ from, to: d || undefined })}
          className="h-11 w-full md:h-9"
        />
      </FormField>
    </div>
  );
}

/* ───────────────────────── Sessions ───────────────────────── */

export type DeviceKind = "desktop" | "laptop" | "phone" | "tablet";
const deviceIcon: Record<DeviceKind, LucideIcon> = {
  desktop: MonitorIcon,
  laptop: LaptopIcon,
  phone: SmartphoneIcon,
  tablet: TabletIcon,
};

export type SessionInfo = {
  id: string;
  device: DeviceKind;
  /** "Chrome on Windows". */
  name: string;
  /** "Kigali, RW". */
  place: string;
  /** Already masked: "197.243.xx.xx". */
  ip: string;
  /** "2 h ago". */
  lastSeen: string;
  current?: boolean;
  activeNow?: boolean;
  trusted?: boolean;
};

/** One device row: icon, browser · OS, place · IP · this device / last seen, Active now or Sign out. */
export function SessionItem({
  session: s,
  onSignOut,
  signingOut,
}: {
  session: SessionInfo;
  onSignOut?: () => void;
  signingOut?: boolean;
}) {
  const Icon = deviceIcon[s.device];
  return (
    <li className="flex items-center gap-3 py-3 not-last:border-b not-last:border-divider">
      <Icon aria-hidden className="size-5 shrink-0 text-ink-3" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
          {s.name}
          {s.trusted ? (
            <span className="text-xs font-normal text-ink-4">· Trusted</span>
          ) : null}
        </div>
        <div className="truncate text-xs text-ink-4">
          {s.place} · <span className="font-mono tabular-nums">{s.ip}</span> ·{" "}
          {s.current ? "This device" : `last seen ${s.lastSeen}`}
        </div>
      </div>
      {s.current || s.activeNow ? (
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-success">
          <Dot tone="success" /> Active now
        </span>
      ) : onSignOut ? (
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 max-md:h-11"
          loading={signingOut}
          onClick={onSignOut}
          aria-label={`Sign out ${s.name}`}
        >
          Sign out
        </Button>
      ) : null}
    </li>
  );
}

/** "Where you're signed in": the current device first, then the rest, and "Sign out of all other sessions" behind a confirm. */
export function SessionList({
  sessions,
  onSignOut,
  onSignOutOthers,
  title = "Where you're signed in",
  description = "Active sessions across your devices",
  className,
}: {
  sessions: SessionInfo[];
  onSignOut?: (id: string) => void;
  onSignOutOthers?: () => void;
  title?: ReactNode;
  description?: ReactNode;
  className?: string;
}) {
  const [confirm, setConfirm] = useState(false);
  const sorted = [...sessions].sort(
    (a, b) => Number(!!b.current) - Number(!!a.current),
  );
  const others = sessions.filter((s) => !s.current).length;
  return (
    <Panel title={title} icon={<MonitorIcon />} className={className}>
      <p className="-mt-1 mb-1 text-xs text-ink-4">{description}</p>
      <ul>
        {sorted.map((s) => (
          <SessionItem
            key={s.id}
            session={s}
            onSignOut={onSignOut ? () => onSignOut(s.id) : undefined}
          />
        ))}
      </ul>
      {onSignOutOthers && others > 0 ? (
        <>
          <button
            type="button"
            onClick={() => setConfirm(true)}
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-medium text-danger outline-none hover:underline focus-visible:ring-3 focus-visible:ring-danger/30"
          >
            <LogOutIcon aria-hidden className="size-4" /> Sign out of all other
            sessions
          </button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={`Sign out of ${others} other session${others === 1 ? "" : "s"}?`}
            description="Those devices will need your password and 2-step code to sign in again. This device stays signed in."
            confirmLabel="Sign out others"
            danger
            onConfirm={() => {
              setConfirm(false);
              onSignOutOthers();
            }}
          />
        </>
      ) : null}
    </Panel>
  );
}

/* ───────────────────────── Out of office ───────────────────────── */

export type OutOfOffice = {
  on: boolean;
  from?: string;
  to?: string;
  delegateId?: string;
  notifyRequesters: boolean;
};
export type DelegateOption = {
  id: string;
  name: string;
  role: string;
  /** "She can approve up to 5,000,000 RWF while you're away." */ note?: string;
  disabledReason?: string;
};

/** Validation for the card (pure; exported for the section's save). */
export function outOfOfficeErrors(v: OutOfOffice, today: string) {
  if (!v.on) return {};
  const e: { from?: string; to?: string; delegate?: string } = {};
  if (!v.from) e.from = "Pick a start date";
  else if (v.from < today) e.from = "Pick a date from today";
  if (!v.to) e.to = "Pick an end date";
  else if (v.from && v.to < v.from) e.to = "End date must be after start";
  if (!v.delegateId) e.delegate = "Choose who approves while you're away";
  return e;
}

/** Switch → dates, delegate, "Tell requesters I'm away", Save. Highlighted while on. */
export function OutOfOfficeCard({
  value,
  delegates,
  today,
  onSave,
  saving,
  className,
}: {
  value: OutOfOffice;
  delegates: DelegateOption[];
  /** "YYYY-MM-DD" (render stays pure; caller passes the clock). */
  today: string;
  onSave: (value: OutOfOffice) => void;
  saving?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [tried, setTried] = useState(false);
  const id = useId();
  const errors = tried ? outOfOfficeErrors(draft, today) : {};
  const delegate = delegates.find((d) => d.id === draft.delegateId);
  const save = () => {
    setTried(true);
    if (Object.keys(outOfOfficeErrors(draft, today)).length) return;
    onSave(draft);
  };
  return (
    <Panel
      title={<label htmlFor={`${id}-on`}>Out of office</label>}
      icon={<CalendarClockIcon />}
      action={
        <Switch
          id={`${id}-on`}
          checked={draft.on}
          onCheckedChange={(on) => setDraft({ ...draft, on })}
        />
      }
      className={cn(
        "transition-shadow",
        draft.on && "border-brand/40 ring-3 ring-brand-ring/60",
        className,
      )}
    >
      <p className="-mt-1 text-xs text-ink-4">
        Delegate approvals and tell teammates while you&apos;re away.
      </p>
      {draft.on ? (
        <div className="mt-4 flex flex-col gap-4">
          <DateRangeField
            from={draft.from}
            to={draft.to}
            min={today}
            required
            error={errors.to}
            onChange={(r) => setDraft({ ...draft, ...r })}
          />
          {errors.from ? (
            <p className="-mt-2 text-xs text-danger">{errors.from}</p>
          ) : null}
          <FormField
            label="Send my approvals to"
            htmlFor={`${id}-to`}
            error={errors.delegate}
            helper={delegate?.note}
          >
            {delegates.length ? (
              <Select
                value={draft.delegateId}
                onValueChange={(delegateId) =>
                  setDraft({ ...draft, delegateId })
                }
              >
                <SelectTrigger id={`${id}-to`} className="h-11 w-full md:h-9">
                  <SelectValue placeholder="Choose a person" />
                </SelectTrigger>
                <SelectContent>
                  {delegates.map((d) => (
                    <SelectItem
                      key={d.id}
                      value={d.id}
                      disabled={!!d.disabledReason}
                      className="min-h-10"
                    >
                      <PersonAvatar name={d.name} size="xs" />
                      {d.name} · {d.role}
                      {d.disabledReason ? (
                        <span className="text-xs text-ink-4">
                          {" "}
                          — {d.disabledReason}
                        </span>
                      ) : null}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p
                id={`${id}-to`}
                className="rounded-control bg-subtle px-3 py-2 text-sm text-ink-3"
              >
                No one with an approval limit at or above yours is available.
              </p>
            )}
          </FormField>
          <label className="flex min-h-11 items-center gap-2.5 text-sm text-ink-2 md:min-h-0">
            <Checkbox
              checked={draft.notifyRequesters}
              onCheckedChange={(c) =>
                setDraft({ ...draft, notifyRequesters: c === true })
              }
            />
            Tell requesters I&apos;m away
          </label>
        </div>
      ) : null}
      {draft.on || value.on ? (
        <div className="mt-4 flex justify-end">
          <Button
            onClick={save}
            loading={saving}
            className="max-md:h-11 max-md:w-full"
          >
            {draft.on ? "Save out of office" : "Turn off out of office"}
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}
