"use client";

import { IS_API } from "@/data/api/source";
import { ClockIcon, KeyRoundIcon, MailIcon, SendIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { ApiError, authApi } from "@/data/api";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify } from "@/lib/feedback";
import {
  AuthHeader,
  AuthIconTile,
  AuthTitle,
  ContactAdmin,
  OfflineNotice,
  SecurityNote,
  useCountdown,
} from "./auth-parts";

const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter your work email.")
  .pipe(z.email("That doesn't look like an email address."));
const RESEND_MS = 60_000;
const resendAt = () => Date.now() + RESEND_MS;

/** S03: request a single-use reset link; the same answer whether or not the email exists. */
export function ForgotPasswordForm() {
  const params = useSearchParams();
  const online = useOnline();
  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<{ token: string; resendAt: number }>();
  const [limited, setLimited] = useState(false);
  const resend = useCountdown(sent?.resendAt);
  const parsed = emailSchema.safeParse(email);
  const error = parsed.success ? undefined : parsed.error.issues[0]?.message;

  const send = async (again = false) => {
    setPending(true);
    try {
      const r = await authApi.requestPasswordReset(email);
      setSent({ token: r.token, resendAt: resendAt() });
      setLimited(false);
      if (again) notify.success("Reset link sent again.");
    } catch (e) {
      if (e instanceof ApiError && e.code === "conflict") setLimited(true);
      else
        notify.error("We couldn't send the link. Try again in a moment.", {
          description: errorText(e),
          retry: () => void send(again),
        });
    } finally {
      setPending(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!error && online) void send();
  };

  if (sent) {
    return (
      <>
        <AuthHeader back={{ href: "/sign-in", label: "Back to sign in" }} />
        <AuthIconTile icon={MailIcon} tone="success" />
        <AuthTitle title="Check your email">
          If <strong className="font-medium text-ink">{email.trim()}</strong>{" "}
          has a PEC account, we sent a link to reset your password.
        </AuthTitle>
        <div aria-live="polite" className="flex flex-col gap-3">
          {limited ? (
            <Banner tone="warning">
              Too many requests. Try again in 10 minutes.
            </Banner>
          ) : null}
          <Callout tone="info">
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon className="size-3.5" aria-hidden /> The link expires in
              30 minutes and can be used once.
            </span>
          </Callout>
          <Button asChild size="lg" className="w-full">
            <a href="mailto:">Open email app</a>
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            disabled={resend.left > 0 || limited || !online}
            loading={pending}
            onClick={() => void send(true)}
          >
            {resend.left > 0 ? `Resend in ${resend.label}` : "Resend link"}
          </Button>
          <Button variant="ghost" asChild className="w-full">
            <Link href="/sign-in">Back to sign in</Link>
          </Button>
          {!IS_API && process.env.NODE_ENV !== "production" ? (
            <Callout tone="info">
              Demo:{" "}
              <Link
                href={`/reset-password/${sent.token}`}
                className="font-medium underline"
              >
                open the reset link
              </Link>{" "}
              from the email.
            </Callout>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <>
      <AuthHeader back={{ href: "/sign-in", label: "Back to sign in" }} />
      <AuthIconTile icon={KeyRoundIcon} />
      <AuthTitle title="Reset your password">
        Enter your work email and we&apos;ll send you a link. We&apos;ll help
        you get back in.
      </AuthTitle>
      <OfflineNotice />
      {limited ? (
        <Banner tone="warning" className="mb-4">
          Too many requests. Try again in 10 minutes.
        </Banner>
      ) : null}
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FormField
          label="Work email"
          htmlFor="email"
          error={touched ? error : undefined}
        >
          <InputGroup>
            <InputGroupAddon>
              <MailIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              id="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoFocus
              placeholder="you@company.rw"
              value={email}
              aria-invalid={touched && !!error}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched(true)}
            />
          </InputGroup>
        </FormField>
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={pending}
          disabled={!online || limited}
        >
          Send reset link <SendIcon data-icon="inline-end" />
        </Button>
      </form>
      <div className="mt-5 flex flex-col gap-5">
        <p className="text-sm text-ink-3">
          No access to this email? <ContactAdmin />
        </p>
        <div className="border-t border-divider pt-5">
          <SecurityNote>
            For your security, reset links work once and expire after 30
            minutes.
          </SecurityNote>
        </div>
      </div>
    </>
  );
}
