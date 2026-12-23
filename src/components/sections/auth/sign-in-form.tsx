"use client";

import { loadMe } from "@/data/remote/me";
import { IS_API } from "@/data/api/source";
import { ArrowRightIcon, MailIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { PasswordField } from "@/components/ui/password-field";
import { authApi, useDb } from "@/data/api";
import type { SignInResult } from "@/data/api/auth";
import { DEMO_PASSWORD, getAttempts, lockedUntil, safeNext } from "@/data/auth";
import { startPageFor } from "@/data/start-page";
import { getSessionUserId } from "@/data/session";
import { useOnline } from "@/hooks/use-online";
import { errorText } from "@/lib/feedback";
import {
  AuthHeader,
  AuthTitle,
  ContactAdmin,
  OfflineNotice,
  SecurityNote,
  useCountdown,
} from "./auth-parts";

const LAST_EMAIL = "pec:last-email";
const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter your work email.")
  .pipe(z.email("That doesn't look like an email address."));
const passwordSchema = z.string().min(1, "Enter your password.");
const fieldError = (schema: z.ZodType, v: string) => {
  const r = schema.safeParse(v);
  return r.success ? undefined : r.error.issues[0]?.message;
};
const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });

type Outcome =
  | Exclude<SignInResult, { status: "ok" } | { status: "verify" }>
  | { status: "error"; message: string };

/** S01: email + password → 2-step (S02), invite setup (S04) or the role's home / `?next=`. */
export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const db = useDb();
  const online = useOnline();
  const next = safeNext(params.get("next"));
  const reason = params.get("reason");
  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(false);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [caps, setCaps] = useState(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const countdown = useCountdown(
    outcome?.status === "locked" ? outcome.until : undefined,
  );

  // Prefill the last email and show an active lock (also after 5 wrong 2-step codes: ?reason=locked).
  useEffect(() => {
    const last = params.get("email") ?? localStorage.getItem(LAST_EMAIL) ?? "";
    const until = last && !IS_API ? lockedUntil(getAttempts(last), Date.now()) : undefined;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of browser storage after hydration */
    if (last) setEmail(last);
    if (until) setOutcome({ status: "locked", until });
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [params]);

  // Signed-in users never see the form.
  useEffect(() => {
    if (IS_API) {
      loadMe().then(
        (u) => u && router.replace(next ?? "/"),
        () => {},
      );
      return;
    }
    const id = getSessionUserId();
    const u = id ? db.users.find((x) => x.id === id) : undefined;
    if (u) router.replace(next ?? startPageFor(db, u));
  }, [db, next, router]);

  const errors = {
    email: fieldError(emailSchema, email),
    password: fieldError(passwordSchema, password),
  };
  const locked = outcome?.status === "locked" && countdown.left > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (errors.email || errors.password || !online || locked) return;
    setPending(true);
    try {
      const r = await authApi.signIn(email, password, keep, next);
      localStorage.setItem(LAST_EMAIL, email.trim());
      if (r.status === "ok") return router.replace(r.to);
      if (r.status === "verify") return router.push("/sign-in/verify");
      setOutcome(r);
    } catch (err) {
      setOutcome({ status: "error", message: errorText(err) });
    } finally {
      setPending(false);
    }
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) =>
    setCaps(e.getModifierState?.("CapsLock") ?? false);
  const forgotHref = `/forgot-password${email && !errors.email ? `?email=${encodeURIComponent(email.trim())}` : ""}`;

  return (
    <>
      <AuthHeader />
      <AuthTitle eyebrow="Welcome back" title="Sign in to your workspace">
        Use the email your administrator invited you with.
      </AuthTitle>
      <OfflineNotice />
      {reason === "expired" && !outcome ? (
        <Banner tone="info" className="mb-4">
          You were signed out after 30 minutes of inactivity. Sign in to
          continue.
        </Banner>
      ) : null}
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FormField
          label="Work email"
          htmlFor="email"
          error={touched.email ? errors.email : undefined}
        >
          <InputGroup>
            <InputGroupAddon>
              <MailIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoFocus
              placeholder="you@company.rw"
              value={email}
              disabled={pending}
              aria-invalid={touched.email && !!errors.email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            />
          </InputGroup>
        </FormField>
        <FormField
          label="Password"
          htmlFor="password"
          aside={
            <Link
              href={forgotHref}
              className="text-[13px] font-medium text-brand-ink hover:underline"
            >
              Forgot password?
            </Link>
          }
          error={touched.password ? errors.password : undefined}
          helper={caps ? "Caps Lock is on." : undefined}
        >
          <PasswordField
            id="password"
            name="password"
            autoComplete="current-password"
            value={password}
            disabled={pending}
            aria-invalid={touched.password && !!errors.password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
            onKeyUp={onKey}
            onKeyDown={onKey}
          />
        </FormField>
        {/* The server's sessions have one fixed length. */}
        {IS_API ? null : (
          <label className="flex items-center gap-2.5 text-sm text-ink-2">
            <Checkbox
              checked={keep}
              onCheckedChange={(v) => setKeep(v === true)}
              disabled={pending}
            />
            Keep me signed in for 7 days
          </label>
        )}
        <div aria-live="polite">
          {outcome?.status === "invalid" ? (
            <Banner tone="danger">
              Email or password is incorrect. You have {outcome.triesLeft}{" "}
              {outcome.triesLeft === 1 ? "try" : "tries"} left before your
              account is locked for 15 minutes.
            </Banner>
          ) : outcome?.status === "locked" && locked ? (
            <Banner tone="danger">
              Too many attempts. Try again at {clock(outcome.until)} (in{" "}
              {countdown.label}) or{" "}
              <Link href={forgotHref} className="font-medium underline">
                reset your password
              </Link>
              .
            </Banner>
          ) : outcome?.status === "deactivated" ? (
            <Banner tone="warning">
              Your account has been deactivated.{" "}
              <ContactAdmin>Contact your administrator</ContactAdmin>.
            </Banner>
          ) : outcome?.status === "invited" ? (
            <Banner tone="info">
              You haven&apos;t finished setting up your account.{" "}
              <Link
                href={`/invite/${outcome.token}`}
                className="font-medium underline"
              >
                Open your invite
              </Link>{" "}
              to choose a password.
            </Banner>
          ) : outcome?.status === "error" ? (
            <Banner tone="danger">
              Couldn&apos;t sign you in. {outcome.message}
            </Banner>
          ) : null}
        </div>
        <Button
          type="submit"
          size="lg"
          loading={pending}
          disabled={!online || locked}
          className="w-full"
        >
          Sign in <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </form>
      <div className="mt-5 flex flex-col gap-5">
        <SecurityNote>Protected with encrypted sign-in.</SecurityNote>
        <div className="border-t border-divider pt-5 text-sm text-ink-3">
          Don&apos;t have access? <ContactAdmin />
        </div>
        {!IS_API && process.env.NODE_ENV !== "production" ? (
          <Callout tone="info">
            Demo: any seeded email (for example aline.mukamana@pec.rw) with
            password <code className="font-mono">{DEMO_PASSWORD}</code>.
          </Callout>
        ) : null}
      </div>
    </>
  );
}
