"use client";

import { IS_API } from "@/data/api/source";
import { LockKeyholeIcon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ErrorState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Banner } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PasswordField } from "@/components/ui/password-field";
import { authApi, useQuery } from "@/data/api";
import { passwordChecks } from "@/data/auth";
import { ROLE_LABELS, type User } from "@/domain/people";
import { useOnline } from "@/hooks/use-online";
import { normalizeRwPhone } from "@/lib/momo";
import { errorText, notify } from "@/lib/feedback";
import { departments } from "@/lib/tones";
import {
  AuthHeader,
  AuthIconTile,
  AuthTitle,
  OfflineNotice,
  PasswordRules,
  SecurityNote,
} from "./auth-parts";

/** S04: choose a password from a reset link (`mode="reset"`) or accept an invite (`mode="invite"`). */
export function SetPasswordForm({
  mode,
  token,
}: {
  mode: "reset" | "invite";
  token: string;
}) {
  const router = useRouter();
  const online = useOnline();
  // One shape for both links: who it is for, and who invited them.
  const q = useQuery<{ status: "valid"; email: string; user?: User; inviter?: User } | { status: "expired" }>(
    async () => {
      if (mode === "reset") return authApi.checkResetToken(token);
      const r = await authApi.checkInvite(token);
      return r.status === "valid" ? { ...r, email: r.user.email } : r;
    },
    [mode, token],
  );
  const info = q.data;
  const user = info?.status === "valid" ? info.user : undefined;
  const email = info?.status === "valid" ? info.email : "";
  const inviter = info?.status === "valid" ? info.inviter : undefined;

  const [name, setName] = useState<string>();
  const [phone, setPhone] = useState<string>();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [terms, setTerms] = useState(false);
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  const fullName = name ?? user?.name ?? "";
  const phoneValue = phone ?? user?.phone ?? "+250 ";
  const rules = passwordChecks(password, email);
  const errors = {
    name:
      mode === "invite" && fullName.trim().length < 2
        ? "Enter your full name."
        : undefined,
    phone:
      mode === "invite" && !normalizeRwPhone(phoneValue)
        ? "Enter a Rwandan number like +250 788 123 456."
        : undefined,
    password: !rules.every((r) => r.ok)
      ? "Your password doesn't meet every rule below."
      : undefined,
    confirm:
      confirm !== password || !confirm ? "Passwords don't match." : undefined,
    terms:
      mode === "invite" && !terms ? "Accept the terms to continue." : undefined,
  };
  const invalid = Object.values(errors).some(Boolean);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (invalid || !online) return;
    setPending(true);
    setFailure(undefined);
    try {
      if (mode === "reset") {
        await authApi.resetPassword(token, password);
        notify.success(
          "Password updated. Sign in with your new password.",
          IS_API || signOutOthers ? "Other devices were signed out." : undefined,
        );
        // The server only returns a masked address.
        router.replace(IS_API ? "/sign-in" : `/sign-in?email=${encodeURIComponent(email)}`);
      } else {
        const r = await authApi.acceptInvite(token, {
          name: fullName,
          phone: phoneValue,
          password,
        });
        router.replace(r.to);
      }
    } catch (err) {
      setFailure(errorText(err));
    } finally {
      setPending(false);
    }
  };

  if (q.loading && !info) return <LinesSkeleton rows={4} />;
  if (q.error)
    return (
      <ErrorState
        title="Couldn't check this link"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (info?.status !== "valid") {
    return (
      <>
        <AuthHeader back={{ href: "/sign-in", label: "Back to sign in" }} />
        <ErrorState
          title={
            mode === "reset"
              ? "This link has expired or was already used."
              : "This invite has expired or was already used."
          }
          description={
            mode === "reset"
              ? "Reset links work once and expire after 30 minutes."
              : "Ask your administrator to send a new invite."
          }
          action={
            mode === "reset" ? (
              <Button asChild>
                <Link href="/forgot-password">Send a new link</Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link href="/sign-in">Back to sign in</Link>
              </Button>
            )
          }
        />
      </>
    );
  }

  const dept = user?.department
    ? departments[user.department].label
    : undefined;
  return (
    <>
      <AuthHeader back={{ href: "/sign-in", label: "Back to sign in" }} />
      <AuthIconTile icon={mode === "reset" ? LockKeyholeIcon : UserPlusIcon} />
      {mode === "reset" ? (
        <AuthTitle title="Choose a new password">
          For <strong className="font-medium text-ink">{email}</strong>.
          You&apos;ll use it the next time you sign in.
        </AuthTitle>
      ) : (
        <AuthTitle title="Join PEC">
          {inviter
            ? `${inviter.name} (${inviter.title})`
            : "Your administrator"}{" "}
          invited you to{" "}
          {dept ? (
            <strong className="font-medium text-ink">{dept}</strong>
          ) : (
            "PEC"
          )}{" "}
          as{" "}
          <strong className="font-medium text-ink">
            {user ? ROLE_LABELS[user.role] : "a member"}
          </strong>
          .
        </AuthTitle>
      )}
      <OfflineNotice />
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {mode === "invite" ? (
          <>
            <FormField
              label="Full name"
              htmlFor="name"
              required
              error={touched ? errors.name : undefined}
            >
              <Input
                id="name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={touched && !!errors.name}
              />
            </FormField>
            <FormField
              label="Phone"
              htmlFor="phone"
              required
              error={touched ? errors.phone : undefined}
              helper="Used for MoMo payouts and urgent alerts."
            >
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                value={phoneValue}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={touched && !!errors.phone}
              />
            </FormField>
          </>
        ) : null}
        <FormField
          label="New password"
          htmlFor="password"
          required
          error={touched ? errors.password : undefined}
        >
          <PasswordField
            id="password"
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={touched && !!errors.password}
            aria-describedby="password-rules"
          />
        </FormField>
        <div id="password-rules">
          <PasswordRules rules={rules} />
        </div>
        <FormField
          label="Confirm password"
          htmlFor="confirm"
          required
          error={
            // Show once submitted, or once they've typed as many characters as the password.
            touched || (confirm && confirm.length >= password.length)
              ? errors.confirm
              : undefined
          }
        >
          <PasswordField
            id="confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={touched && !!errors.confirm}
          />
        </FormField>
        {mode === "reset" ? (
          // The server always signs out every device on reset.
          IS_API ? null : (
          <label className="flex items-center gap-2.5 text-sm text-ink-2">
            <Checkbox
              checked={signOutOthers}
              onCheckedChange={(v) => setSignOutOthers(v === true)}
            />
            Sign out of all other devices
          </label>
          )
        ) : (
          <FormField
            label={<span className="sr-only">Terms</span>}
            error={touched ? errors.terms : undefined}
          >
            <label className="flex items-start gap-2.5 text-sm text-ink-2">
              <Checkbox
                checked={terms}
                onCheckedChange={(v) => setTerms(v === true)}
                className="mt-0.5"
                aria-invalid={touched && !!errors.terms}
              />
              <span>
                I accept the{" "}
                <a
                  href="mailto:support@pec.rw?subject=Terms"
                  className="font-medium text-brand-ink hover:underline"
                >
                  terms of use
                </a>{" "}
                and the staff data policy.
              </span>
            </label>
          </FormField>
        )}
        <div aria-live="polite">
          {failure ? <Banner tone="danger">{failure}</Banner> : null}
        </div>
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={pending}
          disabled={!online}
        >
          {mode === "reset" ? "Update password" : "Join PEC"}
        </Button>
      </form>
      <div className="mt-5 border-t border-divider pt-5">
        <SecurityNote>
          {mode === "reset"
            ? "We'll email you to confirm the change."
            : "You can turn on 2-step verification right after joining."}
        </SecurityNote>
      </div>
    </>
  );
}
