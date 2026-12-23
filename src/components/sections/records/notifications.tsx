"use client";

import { ApprovalDecisionSheet } from "@/components/sections/shared/approvals";
import {
  AtSignIcon,
  BellIcon,
  BellOffIcon,
  CheckCheckIcon,
  CheckIcon,
  ClockIcon,
  InboxIcon,
  MoonIcon,
  SlidersHorizontalIcon,
  WalletIcon,
  ShieldCheckIcon,
  AlertTriangleIcon,
  SettingsIcon,
  CalendarIcon,
  FileSignatureIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { Modal } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  OfflineNote,
} from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { NotificationItem } from "@/components/sections/shared/lists";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FilterChipGroup } from "@/components/ui/filters";
import { FormField } from "@/components/ui/form-field";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  peopleApi,
  realEstateApi,
  recordsApi,
  useQuery,
} from "@/data/api";
import { useOpsDb } from "@/data/api/ops-db";
import { addDays, now, nowIso, today, weekday } from "@/data/clock";
import { openApprovals } from "@/data/selectors/operations";
import {
  CATEGORY_OF,
  dayGroup,
  NOTIF_CATEGORIES,
  NOTIF_TABS,
  notificationView,
  snoozeUntil,
  type NotifCategory,
  type NotifTab,
} from "@/data/selectors/records";
import type { Approval, Notification } from "@/domain/index";
import { check } from "@/domain/permissions";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate } from "@/lib/format";
import { parseAsEnum, useQueryStates } from "@/lib/url-state";
import type { Department } from "@/lib/tones";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const TYPES = ["all", ...NOTIF_CATEGORIES] as const;
const SPEC = {
  tab: { ...parseAsEnum(NOTIF_TABS), default: "unread" as NotifTab },
  type: { ...parseAsEnum(TYPES), default: "all" as (typeof TYPES)[number] },
};
const TAB_LABEL: Record<NotifTab, string> = {
  unread: "Unread",
  all: "All",
  mentions: "Mentions",
  done: "Done",
};
const TYPE_LABEL: Record<NotifCategory, string> = {
  approvals: "Approvals",
  money: "Money",
  alerts: "Alerts",
  mentions: "Mentions",
  system: "System",
};

/* ---------------------------------------------------------------- preferences */

const PREF_ROWS = [
  { id: "approvals", label: "Approvals waiting for me", icon: ShieldCheckIcon },
  { id: "money", label: "Money received", icon: WalletIcon },
  {
    id: "alerts",
    label: "Alerts (budgets, stock, overdue)",
    icon: AlertTriangleIcon,
  },
  { id: "tax", label: "Tax deadlines", icon: CalendarIcon },
  { id: "contracts", label: "Contract expiries", icon: FileSignatureIcon },
  { id: "mentions", label: "Mentions", icon: AtSignIcon },
  { id: "system", label: "System & sync", icon: SettingsIcon },
] as const;
type PrefRow = (typeof PREF_ROWS)[number]["id"];
const CHANNELS = [
  { id: "app", label: "In app" },
  { id: "email", label: "Email" },
  { id: "sms", label: "SMS" },
] as const;
type Channel = (typeof CHANNELS)[number]["id"];
export type NotifPrefs = {
  channels: Record<PrefRow, Record<Channel, boolean>>;
  digest: string;
  quiet: string;
};
const DEFAULT_PREFS: NotifPrefs = {
  channels: {
    approvals: { app: true, email: true, sms: false },
    money: { app: true, email: false, sms: false },
    alerts: { app: true, email: true, sms: false },
    tax: { app: true, email: true, sms: true },
    contracts: { app: true, email: true, sms: false },
    mentions: { app: true, email: true, sms: false },
    system: { app: true, email: false, sms: false },
  },
  digest: "daily-07",
  quiet: "20-07",
};
/** Tax deadline SMS can't be turned off (late VAT costs penalties). */
const LOCKED = (row: PrefRow, ch: Channel) => row === "tax" && ch === "sms";

// shortcut: preferences live in localStorage per user, move to pec_server user settings.
const prefKey = (userId: string) => `pec:notif-prefs:${userId}`;
function useNotifPrefs(userId: string | undefined) {
  const [prefs, setPrefs] = useState<NotifPrefs>(DEFAULT_PREFS);
  useEffect(() => {
    if (!userId) return;
    try {
      const raw = localStorage.getItem(prefKey(userId));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads device storage once after mount
      setPrefs(
        raw
          ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as NotifPrefs) }
          : DEFAULT_PREFS,
      );
    } catch {
      setPrefs(DEFAULT_PREFS);
    }
  }, [userId]);
  const save = (next: NotifPrefs) => {
    setPrefs(next);
    if (!userId) return;
    try {
      localStorage.setItem(prefKey(userId), JSON.stringify(next));
    } catch (e) {
      notify.error("Couldn't save your preferences.", {
        description: errorText(e),
      });
    }
  };
  const muted = NOTIF_CATEGORIES.filter(
    (c) => c in prefs.channels && !prefs.channels[c as PrefRow].app,
  );
  return { prefs, save, muted };
}

/** S53 "How you get notified": types × channels switches, digest and quiet hours. */
export function ChannelPreferencesMatrix({
  prefs,
  onChange,
}: {
  prefs: NotifPrefs;
  onChange: (p: NotifPrefs) => void;
}) {
  const set = (row: PrefRow, ch: Channel, v: boolean) =>
    onChange({
      ...prefs,
      channels: {
        ...prefs.channels,
        [row]: { ...prefs.channels[row], [ch]: v },
      },
    });
  return (
    <div className="flex flex-col gap-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-ink-4">
            <th className="pb-2 font-medium">Type</th>
            {CHANNELS.map((c) => (
              <th key={c.id} className="w-14 pb-2 text-center font-medium">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PREF_ROWS.map((r) => (
            <tr key={r.id} className="border-t border-line">
              <th
                scope="row"
                className="py-2 pr-2 text-left font-normal text-ink-2"
              >
                <span className="flex items-center gap-2">
                  <r.icon className="size-4 shrink-0 text-ink-4" aria-hidden />
                  {r.label}
                </span>
              </th>
              {CHANNELS.map((c) => {
                const sw = (
                  <Switch
                    aria-label={`${c.label} for ${r.label}`}
                    checked={prefs.channels[r.id][c.id]}
                    disabled={LOCKED(r.id, c.id)}
                    onCheckedChange={(v) => set(r.id, c.id, v)}
                  />
                );
                return (
                  <td key={c.id} className="py-2 text-center">
                    <span className="inline-grid min-h-10 place-items-center">
                      {LOCKED(r.id, c.id) ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span tabIndex={0}>{sw}</span>
                          </TooltipTrigger>
                          <TooltipContent>
                            Urgent tax deadlines always send by SMS
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        sw
                      )}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
        <label className="flex items-center gap-3 text-sm text-ink-2">
          <CalendarIcon className="size-4 text-ink-4" aria-hidden />
          <span className="w-24 shrink-0">Daily digest</span>
          <SimpleSelect
            aria-label="Daily digest"
            value={prefs.digest}
            onChange={(v) => onChange({ ...prefs, digest: v })}
            options={[
              { value: "off", label: "Off" },
              { value: "daily-07", label: "Every day at 07:00" },
              { value: "daily-18", label: "Every day at 18:00" },
              { value: "weekly-mon", label: "Mondays at 07:00" },
            ]}
          />
        </label>
        <label className="flex items-center gap-3 text-sm text-ink-2">
          <MoonIcon className="size-4 text-ink-4" aria-hidden />
          <span className="w-24 shrink-0">Quiet hours</span>
          <SimpleSelect
            aria-label="Quiet hours"
            value={prefs.quiet}
            onChange={(v) => onChange({ ...prefs, quiet: v })}
            options={[
              { value: "off", label: "Off" },
              { value: "20-07", label: "20:00 – 07:00 (SMS paused)" },
              { value: "22-06", label: "22:00 – 06:00 (SMS paused)" },
            ]}
          />
        </label>
      </div>
      <Callout tone="info">
        Urgent: tax deadlines in 2 days always send by SMS.
      </Callout>
    </div>
  );
}

/* ---------------------------------------------------------------- page */

const DEPT: Partial<Record<Notification["module"], Department>> = {
  "real-estate": "real-estate",
  events: "events",
  ecommerce: "ecommerce",
  finance: "finance",
  admin: "admin",
  compliance: "tax",
};
const refFromHref = (href: string) =>
  decodeURIComponent(href.split("?")[0].split("/").filter(Boolean).pop() ?? "");

/** S53 notifications inbox (?tab=unread|all|mentions|done &type=approvals|money|alerts|mentions|system). */
export function NotificationsPage() {
  const { user } = useSession();
  const db = useOpsDb("inbox");
  const online = useOnline();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => peopleApi.listNotifications(), []);
  const { prefs, save, muted } = useNotifPrefs(user?.id);
  const [approving, setApproving] = useState<{
    n: Notification;
    a: Approval;
  }>();
  const [replying, setReplying] = useState<Notification>();
  const [prefsOpen, setPrefsOpen] = useState(false);

  const list = data.data ?? [];
  const nowAt = nowIso();
  const v = notificationView(list, {
    tab: q.tab,
    type: q.type,
    muted,
    nowIso: nowAt,
  });

  const run = async (fn: () => Promise<unknown>, fail: string) => {
    try {
      await fn();
    } catch (e) {
      notify.error(fail, {
        description: errorText(e),
        retry: () => run(fn, fail),
      });
    }
  };
  const markAll = () =>
    run(async () => {
      const ids = await peopleApi.markNotificationsRead(
        v.items.filter((n) => !n.readAt).map((n) => n.id),
      );
      if (!ids.length) return notify.info("Nothing unread here.");
      toastUndo(`${ids.length} marked read`, () =>
        peopleApi.markNotificationsUnread(ids),
      );
    }, "Couldn't mark notifications as read.");
  const toggleRead = (n: Notification) =>
    run(
      () =>
        n.readAt
          ? peopleApi.markNotificationsUnread([n.id])
          : peopleApi.markNotificationsRead([n.id]),
      "Couldn't update the notification.",
    );
  const snooze = (n: Notification, preset: "hour" | "tomorrow" | "monday") =>
    run(async () => {
      const until = snoozeUntil(preset, now());
      await recordsApi.snoozeNotifications([n.id], until);
      toastUndo(
        `Snoozed until ${formatDate(until, "medium")} ${new Date(until).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" })}`,
        () => recordsApi.snoozeNotifications([n.id], undefined),
      );
    }, "Couldn't snooze.");
  const done = (n: Notification, isDone: boolean) =>
    run(async () => {
      await recordsApi.setNotificationsDone([n.id], isDone);
      toastUndo(isDone ? "Moved to Done" : "Moved back to the inbox", () =>
        recordsApi.setNotificationsDone([n.id], !isDone),
      );
    }, "Couldn't move the notification.");
  const mute = (n: Notification) => {
    const cat = CATEGORY_OF[n.type] as PrefRow;
    const before = prefs;
    save({
      ...prefs,
      channels: {
        ...prefs.channels,
        [cat]: { ...prefs.channels[cat], app: false },
      },
    });
    toastUndo(`${TYPE_LABEL[CATEGORY_OF[n.type]]} muted in app`, () =>
      save(before),
    );
  };
  const remind = (n: Notification) =>
    run(async () => {
      const slug = refFromHref(n.href);
      const arrears = (await realEstateApi.listArrears()).find(
        (r) => r.tenant.slug === slug,
      );
      if (!arrears) throw new Error("This tenant has no overdue rent.");
      const { tenant } = arrears;
      const r = await realEstateApi.sendRentReminders(
        [arrears.leaseId],
        "sms",
        `Hello ${tenant.name}, your rent is overdue. Please pay as soon as you can. PEC`,
      );
      if (!r.sent) throw new Error("The tenant has no phone number.");
      await peopleApi.markNotificationsRead([n.id]);
      notify.success(`Reminder sent to ${tenant.name}`);
    }, "Couldn't send the reminder.");

  const approvalFor = (n: Notification) => {
    const ref = refFromHref(n.href);
    return openApprovals(db).find(
      (a) => a.subject.ref === ref && a.approverRole === user?.role,
    );
  };

  const actionFor = (n: Notification): ReactNode => {
    if (q.tab === "done") return null;
    if (n.type === "approval") {
      const a = approvalFor(n);
      const ok =
        a &&
        user &&
        check(user, "approvals", "approve", {
          amount: a.amount,
          department: a.departmentId,
          requesterId: a.requesterId,
        }).ok;
      if (a && ok)
        return online ? (
          <Button size="xs" onClick={() => setApproving({ n, a })}>
            Approve
          </Button>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0}>
                <Button size="xs" disabled>
                  Approve
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              You&apos;re offline — approve when you reconnect
            </TooltipContent>
          </Tooltip>
        );
      return (
        <Button size="xs" variant="outline" asChild>
          <Link href={n.href}>Open</Link>
        </Button>
      );
    }
    if (n.type === "mention")
      return (
        <Button size="xs" variant="outline" onClick={() => setReplying(n)}>
          Reply
        </Button>
      );
    if (n.type === "overdue" && n.href.startsWith("/real-estate/tenants/"))
      return (
        <Button
          size="xs"
          variant="outline"
          disabled={!online}
          onClick={() => remind(n)}
        >
          Remind
        </Button>
      );
    return (
      <Button size="xs" variant="outline" asChild>
        <Link
          href={n.href}
          onClick={() =>
            !n.readAt && void peopleApi.markNotificationsRead([n.id])
          }
        >
          View
        </Link>
      </Button>
    );
  };

  const groups = (["today", "yesterday", "older"] as const)
    .map((g) => ({
      g,
      items: v.items.filter((n) => dayGroup(n.createdAt, today()) === g),
    }))
    .filter((x) => x.items.length);
  const groupLabel = (g: "today" | "yesterday" | "older") => {
    if (g === "older") return "Earlier";
    const day = g === "today" ? today() : addDays(today(), -1);
    return `${g === "today" ? "Today" : "Yesterday"} · ${WEEKDAYS[weekday(day)]}, ${formatDate(day, "medium")}`;
  };

  const emptyText: Record<NotifTab, { title: string; description: string }> = {
    unread: {
      title: "You're all caught up",
      description: "Nothing unread. Older items are under All.",
    },
    all: {
      title: "No notifications",
      description: "When something needs you, it shows up here.",
    },
    mentions: {
      title: "No one has mentioned you yet",
      description: "When someone @mentions you on a record, it lands here.",
    },
    done: {
      title: "Nothing done yet",
      description: "Items you mark done move here.",
    },
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Notifications"
        count={v.tabCounts.unread}
        actions={
          <>
            <Button
              variant="outline"
              onClick={markAll}
              disabled={!v.items.some((n) => !n.readAt)}
            >
              <CheckCheckIcon /> Mark all as read
            </Button>
            <Button
              variant="outline"
              className="xl:hidden"
              onClick={() => setPrefsOpen(true)}
            >
              <SlidersHorizontalIcon /> Preferences
            </Button>
          </>
        }
        tabs={
          <Tabs
            value={q.tab}
            onValueChange={(t) => setQ({ tab: t as NotifTab })}
          >
            <TabsList
              variant="line"
              aria-label="Notification views"
              className="max-w-full overflow-x-auto"
            >
              {NOTIF_TABS.map((t) => (
                <TabsTrigger key={t} value={t} className="gap-1.5">
                  {TAB_LABEL[t]}
                  {t !== "all" && v.tabCounts[t] ? (
                    <span className="rounded-full bg-sunken px-1.5 text-xs tabular-nums">
                      {v.tabCounts[t]}
                    </span>
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
      />
      {!online ? (
        <OfflineNote>
          Approve is paused. Other actions sync when you reconnect.
        </OfflineNote>
      ) : null}
      <div className="-mx-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
        <FilterChipGroup
          className="flex-nowrap md:flex-wrap"
          value={q.type}
          onChange={(t) => setQ({ type: t })}
          options={[
            {
              value: "all",
              label: "All",
              count: Object.values(v.typeCounts).reduce((s, x) => s + x, 0),
            },
            ...NOTIF_CATEGORIES.map((c) => ({
              value: c,
              label: TYPE_LABEL[c],
              count: v.typeCounts[c],
            })),
          ]}
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <section
            className="rounded-card border border-line bg-surface p-2 shadow-xs md:p-3"
            aria-live="polite"
            aria-busy={data.loading}
          >
            {data.error && !data.data ? (
              <ErrorState
                title="Couldn't load notifications"
                description={data.error.message}
                onRetry={data.retry}
              />
            ) : data.loading && !data.data ? (
              <div className="p-3">
                <LinesSkeleton rows={6} />
              </div>
            ) : !v.items.length ? (
              <EmptyState
                icon={<InboxIcon />}
                title={emptyText[q.tab].title}
                description={
                  q.type !== "all"
                    ? `No ${TYPE_LABEL[q.type].toLowerCase()} in this view.`
                    : emptyText[q.tab].description
                }
                action={
                  q.type !== "all" ? (
                    <Button
                      variant="outline"
                      onClick={() => setQ({ type: "all" })}
                    >
                      Show all types
                    </Button>
                  ) : q.tab === "unread" ? (
                    <Button
                      variant="outline"
                      onClick={() => setQ({ tab: "all" })}
                    >
                      See all notifications
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                {groups.map(({ g, items }) => (
                  <div key={g}>
                    <h2 className="px-3 pt-3 pb-1 text-[15px] font-semibold">
                      {groupLabel(g)}
                    </h2>
                    <ul className="flex flex-col">
                      {items.map((n) => (
                        <li key={n.id}>
                          <NotificationItem
                            n={n}
                            onOpen={(x) =>
                              !x.readAt &&
                              void peopleApi.markNotificationsRead([x.id])
                            }
                            tag={
                              DEPT[n.module] ? (
                                <DepartmentChip
                                  department={DEPT[n.module]!}
                                  className="text-[11px]"
                                />
                              ) : (
                                <Chip tone="neutral" className="text-[11px]">
                                  Operations
                                </Chip>
                              )
                            }
                            action={actionFor(n)}
                            menu={
                              <ActionMenu
                                label={`More for ${n.title}`}
                                items={
                                  q.tab === "done"
                                    ? [
                                        {
                                          label: "Move back to inbox",
                                          icon: <InboxIcon />,
                                          onSelect: () => done(n, false),
                                        },
                                      ]
                                    : [
                                        {
                                          label: n.readAt
                                            ? "Mark unread"
                                            : "Mark read",
                                          icon: <CheckIcon />,
                                          onSelect: () => toggleRead(n),
                                        },
                                        {
                                          label: "Snooze 1 hour",
                                          icon: <ClockIcon />,
                                          onSelect: () => snooze(n, "hour"),
                                        },
                                        {
                                          label: "Snooze until tomorrow 08:00",
                                          icon: <ClockIcon />,
                                          onSelect: () => snooze(n, "tomorrow"),
                                        },
                                        {
                                          label: "Snooze until next Monday",
                                          icon: <ClockIcon />,
                                          onSelect: () => snooze(n, "monday"),
                                        },
                                        {
                                          label: `Mute ${TYPE_LABEL[CATEGORY_OF[n.type]].toLowerCase()}`,
                                          icon: <BellOffIcon />,
                                          onSelect: () => mute(n),
                                        },
                                        "separator",
                                        {
                                          label: "Mark done",
                                          icon: <CheckCheckIcon />,
                                          onSelect: () => done(n, true),
                                        },
                                      ]
                                }
                              />
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <p className="py-3 text-center text-[13px] text-ink-4">
                  You&apos;re up to date
                  {q.tab === "unread" ? "" : " for older notifications"}.
                </p>
              </>
            )}
          </section>
          {v.mutedHidden ? (
            <p className="mt-3 text-[13px] text-ink-4">
              {v.mutedHidden} from muted types hidden.{" "}
              <button
                type="button"
                className="font-medium text-brand-ink underline-offset-2 hover:underline"
                onClick={() =>
                  save({
                    ...prefs,
                    channels: Object.fromEntries(
                      Object.entries(prefs.channels).map(([k, c]) => [
                        k,
                        { ...c, app: true },
                      ]),
                    ) as NotifPrefs["channels"],
                  })
                }
              >
                Unmute all
              </button>
            </p>
          ) : null}
        </div>
        <aside className="flex flex-col gap-5 xl:col-span-4">
          <Panel
            title="How you get notified"
            icon={<BellIcon />}
            className="max-xl:hidden"
          >
            <ChannelPreferencesMatrix prefs={prefs} onChange={save} />
          </Panel>
          <Panel title={`Snoozed (${v.snoozed.length})`} icon={<ClockIcon />}>
            {v.snoozed.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {v.snoozed.map((n) => (
                  <li
                    key={n.id}
                    className="flex items-center gap-2 py-2 text-sm"
                  >
                    <Link
                      href={n.href}
                      className="min-w-0 flex-1 truncate hover:underline"
                    >
                      {n.title}
                    </Link>
                    <span className="shrink-0 text-xs text-ink-4">
                      until {formatDate(n.snoozedUntil!, "short")}
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() =>
                        run(
                          () =>
                            recordsApi.snoozeNotifications([n.id], undefined),
                          "Couldn't unsnooze.",
                        )
                      }
                    >
                      Unsnooze
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-4">
                Nothing snoozed. Use ⋯ on a notification to snooze it.
              </p>
            )}
          </Panel>
        </aside>
      </div>

      <Modal
        open={prefsOpen}
        onOpenChange={setPrefsOpen}
        title="How you get notified"
        size="md"
      >
        <ChannelPreferencesMatrix prefs={prefs} onChange={save} />
      </Modal>
      {approving ? (
        <ApprovalDecisionSheet
          key={approving.a.id}
          approval={approving.a}
          mode="approve"
          onOpenChange={(o) => !o && setApproving(undefined)}
          onDone={() => void peopleApi.markNotificationsRead([approving.n.id])}
        />
      ) : null}
      {replying ? (
        <ReplyModal
          key={replying.id}
          n={replying}
          onClose={() => setReplying(undefined)}
        />
      ) : null}
    </div>
  );
}

function ReplyModal({ n, onClose }: { n: Notification; onClose: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const ref = refFromHref(n.href);
  const send = async () => {
    if (!text.trim()) return setError("Write a reply first.");
    setBusy(true);
    try {
      await peopleApi.addComment(
        { type: n.href.split("/").filter(Boolean)[0] ?? "record", id: ref },
        ref,
        text,
      );
      await peopleApi.markNotificationsRead([n.id]);
      notify.success(`Reply posted on ${ref}`);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Reply on ${ref}`}
      description={n.body}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={send}>
            Post reply
          </Button>
        </>
      }
    >
      <FormField label="Reply" htmlFor="reply-text" error={error}>
        <Textarea
          id="reply-text"
          autoFocus
          value={text}
          onChange={(e) => (setText(e.target.value), setError(undefined))}
          rows={4}
          maxLength={2000}
        />
      </FormField>
    </Modal>
  );
}
