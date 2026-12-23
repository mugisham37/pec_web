"use client";

import { useOrgDb } from "@/data/api/org-db";
import {
  KeyRoundIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserRoundIcon,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session";
import {
  DiscardChangesDialog,
  UnsavedChangesBar,
} from "@/components/blocks/bars";
import { Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { Modal } from "@/components/blocks/overlays";
import {
  SessionList,
  SettingRow,
  type DeviceKind,
  type SessionInfo,
} from "@/components/blocks/settings";
import { Button } from "@/components/ui/button";
import { LockedInput } from "@/components/ui/field-state";
import { FormField } from "@/components/ui/form-field";
import { PasswordField } from "@/components/ui/password-field";
import { profileApi } from "@/data/api";
import {
  detailsErrors,
  mySessions,
  newPasswordError,
  preferencesOf,
  type MyDetails,
} from "@/data/api/profile";
import {
  getOnboarding,
  passwordChecks,
  setOnboarding,
} from "@/data/auth";
import { daysBetween, today } from "@/data/clock";
import { ROLE_LABELS, type Session, type User } from "@/domain/people";
import { useDirtyForm } from "@/hooks/use-dirty-form";
import { errorText } from "@/lib/feedback";
import { formatRelative } from "@/lib/format";
import { ChangedInput } from "@/components/sections/admin/settings-parts";
import { OutOfOfficePanel } from "./out-of-office";
import { departmentLabel } from "./profile-shell";

const kind = (s: Session): DeviceKind =>
  /iOS|Android/.test(s.os) ? "phone" : "laptop";
const maskIp = (ip: string) =>
  ip.split(".").slice(0, 2).concat("xx", "xx").join(".");
export const toSessionInfo = (s: Session): SessionInfo => ({
  id: s.id,
  device: kind(s),
  name: s.device,
  place: s.place ? `${s.place}, RW` : [s.browser, s.os].filter(Boolean).join(" · "),
  ip: s.ip ? maskIp(s.ip) : "",
  lastSeen: `${formatRelative(s.lastSeenAt)} ago`.replace(
    "now ago",
    "just now",
  ),
  current: s.current,
});

/** S58 `/profile/security`: my details, sign-in & security, sessions and out of office. */
export function ProfileSecurity() {
  const { user } = useSession();
  if (!user) return null;
  return <Security key={user.id} user={user} />;
}

function Security({ user }: { user: User }) {
  const db = useOrgDb();
  const params = useSearchParams();
  const prefs = preferencesOf(db, user);
  const sessions = mySessions(db, user.id);
  const manager = db.users.find((u) => u.id === user.managerId);
  const [welcome, setWelcome] = useState(
    () =>
      params.get("welcome") === "1" ||
      (!!user.invitedAt && !getOnboarding(user.id).profileDone),
  );
  const form = useDirtyForm<MyDetails>(
    { name: user.name, phone: user.phone },
    { name: "Full name", phone: "Phone" },
  );
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState<"password">();
  const errors = tried ? detailsErrors(form.values) : {};
  const changedAt =
    prefs.security?.passwordChangedAt ?? user.invitedAt ?? user.createdAt;
  const age = changedAt ? daysBetween(changedAt.slice(0, 10), today()) : undefined;

  const save = async () => {
    setTried(true);
    if (Object.keys(detailsErrors(form.values)).length) return;
    setSaving(true);
    try {
      const u = await profileApi.updateMyDetails(form.values);
      form.commit({ name: u.name, phone: u.phone });
      setTried(false);
      setOnboarding(user.id, { profileDone: true });
      toast.success("Profile saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  const confirmWelcome = () => {
    setOnboarding(user.id, { profileDone: true });
    setWelcome(false);
    toast.success("You're all set");
  };

  const signOut = async (id: string) => {
    try {
      const s = await profileApi.signOutSession(id);
      toast.success(`Signed out of ${s.device}`);
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const signOutOthers = async () => {
    try {
      const n = await profileApi.signOutOtherSessions();
      toast.success(`Signed out of ${n} other session${n === 1 ? "" : "s"}`);
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const field = (
    k: keyof MyDetails,
    label: string,
    extra: { inputMode?: "tel"; autoComplete?: string } = {},
  ) => (
    <FormField label={label} htmlFor={`me-${k}`} required error={errors[k]}>
      <ChangedInput
        id={`me-${k}`}
        value={form.values[k]}
        changed={form.isChanged(k)}
        was={form.saved[k]}
        aria-invalid={errors[k] ? true : undefined}
        onChange={(e) => form.set(k, e.target.value)}
        {...extra}
      />
    </FormField>
  );

  return (
    <div className="flex flex-col gap-5 pb-24 md:pb-6">
      <PageHeader
        title="Profile & security"
        description="Only you can change these. Role and department are set by an admin."
      />
      {welcome ? (
        <section
          aria-labelledby="welcome-title"
          className="flex flex-col gap-3 rounded-card border border-brand/30 bg-brand-tint p-4 sm:flex-row sm:items-center"
        >
          <SparklesIcon
            aria-hidden
            className="size-5 shrink-0 text-brand-ink"
          />
          <div className="min-w-0 flex-1">
            <h2 id="welcome-title" className="font-semibold text-ink">
              Welcome to PEC, {user.name.split(" ")[0]}
            </h2>
            <p className="text-sm text-ink-3">
              Check your name and phone. Your
              role and department were set by {manager?.name ?? "your admin"}.
            </p>
          </div>
          <Button
            variant="outline"
            className="shrink-0 max-md:h-11"
            onClick={confirmWelcome}
          >
            Looks good
          </Button>
        </section>
      ) : null}
      <UnsavedChangesBar
        variant="inline"
        show={form.dirty}
        summary={form.summary}
        saving={saving}
        onDiscard={() => (form.reset(), setTried(false))}
        onSave={save}
      />
      <DiscardChangesDialog guard={form.guard} />

      <Panel title="Your details" icon={<UserRoundIcon />}>
        <div className="grid gap-4 @lg:grid-cols-2">
          {field("name", "Full name", { autoComplete: "name" })}
          <FormField label="Work email" htmlFor="me-email">
            <LockedInput
              id="me-email"
              value={user.email}
              why="Ask an admin to change"
            />
          </FormField>
          {field("phone", "Phone", { inputMode: "tel", autoComplete: "tel" })}
          <FormField label="Role" htmlFor="me-role">
            <LockedInput
              id="me-role"
              value={ROLE_LABELS[user.role]}
              why="Set by system admin"
            />
          </FormField>
          <FormField label="Department" htmlFor="me-dept">
            <LockedInput id="me-dept" value={departmentLabel(user)} />
          </FormField>
          <FormField label="Reports to" htmlFor="me-mgr">
            <LockedInput
              id="me-mgr"
              value={
                manager
                  ? `${manager.name} · ${ROLE_LABELS[manager.role]}`
                  : "No one"
              }
            />
          </FormField>
        </div>
      </Panel>

      <Panel title="Sign-in & security" icon={<ShieldCheckIcon />}>
        <SettingRow
          icon={<KeyRoundIcon />}
          title="Password"
          meta={
            age === undefined
              ? undefined
              : age <= 0
              ? "changed today"
              : `changed ${age} day${age === 1 ? "" : "s"} ago`
          }
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => setModal("password")}
            >
              Change password
            </Button>
          }
        />
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <SessionList
          sessions={sessions.map(toSessionInfo)}
          onSignOut={signOut}
          onSignOutOthers={signOutOthers}
        />
        <OutOfOfficePanel compact />
      </div>

      {modal === "password" ? (
        <ChangePasswordModal
          email={user.email}
          onClose={() => setModal(undefined)}
        />
      ) : null}
    </div>
  );
}

function ChangePasswordModal({
  email,
  onClose,
}: {
  email: string;
  onClose: () => void;
}) {
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const rules = passwordChecks(v.next, email);
  const submit = async () => {
    const bad = !v.current
      ? "Enter your current password"
      : newPasswordError(v.current, v.next, v.confirm, email);
    if (bad) return setError(bad);
    setBusy(true);
    setError(undefined);
    try {
      const n = await profileApi.changePassword(v.current, v.next, v.confirm);
      toast.success(
        n ? "Password changed — other devices signed out" : "Password changed",
      );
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
      title="Change password"
      description="Your other devices are signed out when you change it. This one stays signed in."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy}>
            Change password
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <FormField
          label="Current password"
          htmlFor="pw-current"
        >
          <PasswordField
            id="pw-current"
            autoComplete="current-password"
            value={v.current}
            onChange={(e) => setV({ ...v, current: e.target.value })}
          />
        </FormField>
        <FormField label="New password" htmlFor="pw-next">
          <PasswordField
            id="pw-next"
            autoComplete="new-password"
            showStrength
            value={v.next}
            onChange={(e) => setV({ ...v, next: e.target.value })}
          />
        </FormField>
        <ul
          className="grid gap-1 text-xs sm:grid-cols-2"
          aria-label="Password rules"
        >
          {rules.map((r) => (
            <li key={r.id} className={r.ok ? "text-success" : "text-ink-4"}>
              {r.ok ? "✓" : "•"} {r.label}
            </li>
          ))}
        </ul>
        <FormField label="Type it again" htmlFor="pw-confirm">
          <PasswordField
            id="pw-confirm"
            autoComplete="new-password"
            value={v.confirm}
            onChange={(e) => setV({ ...v, confirm: e.target.value })}
          />
        </FormField>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
