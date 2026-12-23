"use client";

import { useOrgDb } from "@/data/api/org-db";
import { BellIcon, LockIcon, MoonIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session";
import {
  DiscardChangesDialog,
  UnsavedChangesBar,
} from "@/components/blocks/bars";
import { Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { profileApi } from "@/data/api";
import { preferencesOf } from "@/data/api/profile";
import {
  LOCKED_NOTIFICATION_EVENTS,
  NOTIFICATION_EVENTS,
  type NotificationEvent,
  type UserPreferences,
} from "@/domain/settings";
import type { User } from "@/domain/people";
import { useDirtyForm } from "@/hooks/use-dirty-form";
import { errorText } from "@/lib/feedback";

const EVENTS: Record<NotificationEvent, { label: string; sub: string }> = {
  approval: {
    label: "Approvals waiting",
    sub: "Something needs your decision",
  },
  payment: { label: "Payments", sub: "Money received or sent" },
  overdue: { label: "Overdue", sub: "Rent, invoices and bills past due" },
  deadline: { label: "Tax deadlines", sub: "VAT, PAYE and WHT due dates" },
  mention: {
    label: "Mentions & comments",
    sub: "Someone wrote to you on a record",
  },
  stock: { label: "Low stock", sub: "Products below their reorder level" },
  reminder: { label: "Reminders", sub: "Receipts to send, leases ending" },
  security: {
    label: "Security alerts",
    sub: "New sign-ins and password changes",
  },
};
const CHANNELS = [
  { id: "inApp", label: "In-app" },
  { id: "email", label: "Email" },
  { id: "sms", label: "SMS" },
] as const;
type Form = {
  notifications: UserPreferences["notifications"];
  digest: UserPreferences["digest"];
  quiet: boolean;
  quietFrom: string;
  quietTo: string;
};
const toForm = (p: UserPreferences): Form => ({
  notifications: p.notifications,
  digest: p.digest,
  quiet: !!p.quietHours,
  quietFrom: p.quietHours?.from ?? "20:00",
  quietTo: p.quietHours?.to ?? "07:00",
});
const LABELS: Record<keyof Form, string> = {
  notifications: "Alerts",
  digest: "Daily digest",
  quiet: "Quiet hours",
  quietFrom: "Quiet from",
  quietTo: "Quiet until",
};

/** S58 `/profile/notifications`: event × channel switches, digest and quiet hours. */
export function NotificationPrefsPage() {
  const { user } = useSession();
  const db = useOrgDb();
  if (!user) return null;
  return (
    <Prefs
      key={user.id}
      user={user}
      initial={toForm(preferencesOf(db, user))}
    />
  );
}

function Prefs({ user, initial }: { user: User; initial: Form }) {
  const form = useDirtyForm<Form>(initial, LABELS);
  const [saving, setSaving] = useState(false);
  const v = form.values;
  const locked = (e: NotificationEvent, c: string) =>
    LOCKED_NOTIFICATION_EVENTS.includes(e) && c !== "sms";
  const toggle = (
    e: NotificationEvent,
    c: (typeof CHANNELS)[number]["id"],
    on: boolean,
  ) =>
    form.set("notifications", {
      ...v.notifications,
      [e]: { ...v.notifications[e], [c]: on },
    });
  const save = async () => {
    setSaving(true);
    try {
      const p = await profileApi.saveNotificationPrefs({
        notifications: v.notifications,
        digest: v.digest,
        quietHours: v.quiet ? { from: v.quietFrom, to: v.quietTo } : undefined,
      });
      form.commit(toForm(p));
      toast.success("Notification settings saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  const sw = (e: NotificationEvent, c: (typeof CHANNELS)[number]) => (
    <Switch
      checked={v.notifications[e][c.id]}
      disabled={locked(e, c.id)}
      onCheckedChange={(on) => toggle(e, c.id, on)}
      aria-label={`${EVENTS[e].label} by ${c.label}`}
    />
  );
  return (
    <div className="flex flex-col gap-5 pb-24 md:pb-6">
      <PageHeader
        title="Notifications"
        description={`What reaches you, and where. SMS goes to ${user.phone}.`}
      />
      <UnsavedChangesBar
        variant="inline"
        show={form.dirty}
        summary={form.summary}
        saving={saving}
        onDiscard={form.reset}
        onSave={save}
      />
      <DiscardChangesDialog guard={form.guard} />
      <Panel title="Alerts" icon={<BellIcon />} bodyClassName="p-0">
        <table className="w-full text-sm max-md:hidden">
          <thead>
            <tr className="border-b border-divider text-left text-xs text-ink-4">
              <th scope="col" className="px-5 py-2.5 font-medium">
                Event
              </th>
              {CHANNELS.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className="w-24 px-3 py-2.5 text-center font-medium"
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {NOTIFICATION_EVENTS.map((e) => (
              <tr key={e}>
                <th scope="row" className="px-5 py-3 text-left font-normal">
                  <span className="flex items-center gap-1.5 font-medium text-ink">
                    {EVENTS[e].label}
                    {LOCKED_NOTIFICATION_EVENTS.includes(e) ? (
                      <LockIcon
                        aria-label="Always on"
                        className="size-3.5 text-ink-4"
                      />
                    ) : null}
                  </span>
                  <span className="block text-xs text-ink-4">
                    {LOCKED_NOTIFICATION_EVENTS.includes(e)
                      ? "Can't be turned off in-app or by email"
                      : EVENTS[e].sub}
                  </span>
                </th>
                {CHANNELS.map((c) => (
                  <td key={c.id} className="px-3 py-3 text-center">
                    {sw(e, c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="divide-y divide-divider md:hidden">
          {NOTIFICATION_EVENTS.map((e) => (
            <li key={e} className="px-4 py-3">
              <div className="flex items-center gap-1.5 font-medium">
                {EVENTS[e].label}
                {LOCKED_NOTIFICATION_EVENTS.includes(e) ? (
                  <LockIcon
                    aria-label="Always on"
                    className="size-3.5 text-ink-4"
                  />
                ) : null}
              </div>
              <div className="text-xs text-ink-4">
                {LOCKED_NOTIFICATION_EVENTS.includes(e)
                  ? "Can't be turned off in-app or by email"
                  : EVENTS[e].sub}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {CHANNELS.map((c) => (
                  <label
                    key={c.id}
                    className="flex min-h-11 items-center gap-2 text-sm text-ink-2"
                  >
                    {sw(e, c)}
                    {c.label}
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Delivery" icon={<MoonIcon />}>
        <div className="grid gap-4 @lg:grid-cols-2">
          <FormField
            label="Digest email"
            htmlFor="nt-digest"
            helper="One summary instead of separate emails for low-priority alerts"
          >
            <Select
              value={v.digest}
              onValueChange={(d) => form.set("digest", d as Form["digest"])}
            >
              <SelectTrigger id="nt-digest" className="h-11 w-full md:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Off</SelectItem>
                <SelectItem value="daily">Daily at 07:00</SelectItem>
                <SelectItem value="weekly">Weekly, Monday 07:00</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <div className="flex flex-col gap-2">
            <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium text-ink-2 md:min-h-9">
              <Switch
                checked={v.quiet}
                onCheckedChange={(q) => form.set("quiet", q)}
              />
              Quiet hours (no SMS or push, except security)
            </label>
            {v.quiet ? (
              <div className="grid grid-cols-2 gap-3">
                <FormField label="From" htmlFor="nt-qf">
                  <Input
                    id="nt-qf"
                    type="time"
                    value={v.quietFrom}
                    onChange={(e) => form.set("quietFrom", e.target.value)}
                    className="h-11 md:h-9"
                  />
                </FormField>
                <FormField label="Until" htmlFor="nt-qt">
                  <Input
                    id="nt-qt"
                    type="time"
                    value={v.quietTo}
                    onChange={(e) => form.set("quietTo", e.target.value)}
                    className="h-11 md:h-9"
                  />
                </FormField>
              </div>
            ) : null}
          </div>
        </div>
      </Panel>
    </div>
  );
}
