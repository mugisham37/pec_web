"use client";

import { BackupCodeList, useTwoStepSetup } from "./two-step";
import { IS_API } from "@/data/api/source";
import { useOrgDb } from "@/data/api/org-db";
import {
  CopyIcon,
  DownloadIcon,
  KeyRoundIcon,
  LaptopIcon,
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
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import {
  SessionList,
  SettingRow,
  type DeviceKind,
  type SessionInfo,
} from "@/components/blocks/settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { LockedInput } from "@/components/ui/field-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PasswordField } from "@/components/ui/password-field";
import { peopleApi, profileApi } from "@/data/api";
import {
  backupCodesLeft,
  detailsErrors,
  mySessions,
  newPasswordError,
  preferencesOf,
  type MyDetails,
} from "@/data/api/profile";
import {
  DEMO_OTP,
  DEMO_PASSWORD,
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
  trusted: s.trusted,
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
  const [modal, setModal] = useState<
    "password" | "codes" | "two-step" | "devices"
  >();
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
  const trusted = sessions.filter((s) => s.trusted);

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
              Check your name and phone, then turn on 2-step verification. Your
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
        {!user.mfa ? (
          <Callout tone="warning" className="mb-2">
            Turn on 2-step verification. It stops someone who learns your
            password from signing in.
          </Callout>
        ) : null}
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
        <SettingRow
          icon={<ShieldCheckIcon />}
          title="2-step verification"
          meta={user.mfa ? "Authenticator app" : undefined}
          status={
            <Badge variant={user.mfa ? "success" : "warning"}>
              {user.mfa ? "On" : "Off"}
            </Badge>
          }
          action={
            user.mfa ? (
              <Button
                size="sm"
                variant="link"
                className="px-0"
                onClick={() => setModal("codes")}
              >
                Show backup codes ({backupCodesLeft(prefs)} left)
              </Button>
            ) : (
              <Button size="sm" onClick={() => setModal("two-step")}>
                Turn on
              </Button>
            )
          }
        />
        <SettingRow
          icon={<LaptopIcon />}
          title="Trusted devices"
          meta={`${trusted.length} trusted device${trusted.length === 1 ? "" : "s"}`}
          action={
            trusted.length ? (
              <Button
                size="sm"
                variant="link"
                className="px-0"
                onClick={() => setModal("devices")}
              >
                Manage
              </Button>
            ) : undefined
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
      {modal === "codes" ? (
        <BackupCodesModal onClose={() => setModal(undefined)} />
      ) : null}
      {modal === "two-step" ? (
        <TwoStepModal onClose={() => setModal(undefined)} />
      ) : null}
      <SidePanel
        open={modal === "devices"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title="Trusted devices"
        description="These skip the 2-step code for 30 days. Remove one and it asks for a code next time."
      >
        <ul className="divide-y divide-divider">
          {trusted.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">
                  {s.device}
                  {s.current ? (
                    <span className="font-normal text-ink-4">
                      {" "}
                      · this device
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-ink-4">
                  {s.place || s.browser} · last seen {formatRelative(s.lastSeenAt)}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="max-md:h-11"
                onClick={() =>
                  profileApi.untrustSession(s.id).then(
                    () =>
                      toast.success(`${s.device} removed from trusted devices`),
                    (e: unknown) => toast.error(errorText(e)),
                  )
                }
              >
                Remove
              </Button>
            </li>
          ))}
          {!trusted.length ? (
            <li className="py-6 text-center text-sm text-ink-4">
              No trusted devices.
            </li>
          ) : null}
        </ul>
      </SidePanel>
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
          helper={IS_API ? undefined : `Demo password: ${DEMO_PASSWORD}`}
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

function OtpField({
  value,
  onChange,
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
}) {
  return (
    <FormField
      label="6-digit code from your app"
      htmlFor="otp"
      helper={IS_API ? undefined : `Demo code: ${DEMO_OTP}`}
    >
      <Input
        id="otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && onEnter()}
        className="h-11 font-mono text-lg tracking-[0.3em] md:h-10"
      />
    </FormField>
  );
}

function BackupCodesModal({ onClose }: { onClose: () => void }) {
  const [otp, setOtp] = useState("");
  const [codes, setCodes] = useState<string[]>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [regen, setRegen] = useState(false);
  const reveal = async (regenerate = false) => {
    setBusy(true);
    setError(undefined);
    try {
      setCodes(await profileApi.revealBackupCodes(otp, regenerate));
      if (regenerate)
        toast.success("New backup codes made. The old ones no longer work.");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const text = codes?.join("\n") ?? "";
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([`PEC backup codes\nEach code works once.\n\n${text}\n`], {
        type: "text/plain",
      }),
    );
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: "pec-backup-codes.txt",
    });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Backup codes"
      description={
        codes
          ? "Each code works once, when you can't use your phone. Keep them somewhere safe."
          : "Confirm it's you first."
      }
      footer={
        codes ? (
          <>
            <Button variant="outline" onClick={() => setRegen(true)}>
              Make new codes
            </Button>
            <Button onClick={onClose}>Done</Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => (IS_API ? setRegen(true) : void reveal())}
              loading={busy}
              disabled={otp.length !== 6}
            >
              {IS_API ? "Make new codes" : "Show codes"}
            </Button>
          </>
        )
      }
    >
      {codes ? (
        <div className="flex flex-col gap-3">
          <ul className="grid grid-cols-2 gap-2 rounded-card border border-line bg-subtle p-3 font-mono text-sm tabular-nums">
            {codes.map((c) => (
              <li
                key={c}
                className="rounded-[8px] bg-surface px-2 py-1.5 text-center"
              >
                {c}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-11"
              onClick={() =>
                navigator.clipboard
                  .writeText(text)
                  .then(() => toast.success("Codes copied"))
              }
            >
              <CopyIcon /> Copy
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-11"
              onClick={download}
            >
              <DownloadIcon /> Download
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <OtpField
            value={otp}
            onChange={setOtp}
            onEnter={() => otp.length === 6 && (IS_API ? setRegen(true) : void reveal())}
          />
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
      )}
      <ConfirmDialog
        open={regen}
        onOpenChange={setRegen}
        title="Make new backup codes?"
        description="Your old codes stop working right away."
        confirmLabel="Make new codes"
        danger
        loading={busy}
        onConfirm={() => (setRegen(false), void reveal(true))}
      />
    </Modal>
  );
}

function TwoStepModal({ onClose }: { onClose: () => void }) {
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[]>();
  const setup = useTwoStepSetup(true);
  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const made = await peopleApi.enableTwoStep(otp);
      toast.success("2-step verification is on");
      if (made.length) setCodes(made);
      else onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  if (codes)
    return (
      <Modal
        open
        onOpenChange={(o) => !o && onClose()}
        title="Save your backup codes"
        description="Each works once, when you can't use your phone. They are not shown again."
        footer={<Button onClick={onClose}>I saved them</Button>}
      >
        <BackupCodeList codes={codes} />
      </Modal>
    );
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Turn on 2-step verification"
      description="Add PEC in Google Authenticator or Microsoft Authenticator, then type the code it shows."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={otp.length !== 6}>
            Turn on
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="rounded-card border border-line bg-subtle p-3 text-sm text-ink-3">
          Setup key{" "}
          <code className="font-mono font-semibold text-ink">
            {IS_API ? (setup.data?.secret ?? "…") : "PEC4 DEMO 2468 10QX"}
          </code>
        </p>
        <OtpField
          value={otp}
          onChange={setOtp}
          onEnter={() => otp.length === 6 && void submit()}
        />
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <p className="text-xs text-ink-4">
          Lost your phone later? Use a backup code, or ask your system admin to reset it.
        </p>
      </div>
    </Modal>
  );
}
