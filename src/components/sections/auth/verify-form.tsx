"use client";

import { IS_API } from "@/data/api/source";
import { InfoIcon, SmartphoneIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { authApi } from "@/data/api";
import { pendingSignIn } from "@/data/api/auth";
import { DEMO_BACKUP_CODES, DEMO_OTP } from "@/data/auth";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify } from "@/lib/feedback";
import {
  AuthHeader,
  AuthIconTile,
  AuthTitle,
  ContactAdmin,
  OfflineNotice,
  SecurityNote,
} from "./auth-parts";

const BACKUP_SHAPE = IS_API ? "XXXXX-XXXXX" : "XXXX-XXXX";
const SLOT =
  "size-12 rounded-[10px] border border-line bg-surface text-lg font-semibold shadow-xs first:rounded-[10px] last:rounded-[10px] max-[380px]:size-10 data-[active=true]:border-brand data-[active=true]:ring-brand-ring";

/** S02: 6-digit code after the password (or a backup code via `?method=backup`). Auto-submits on the sixth digit. */
export function VerifyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const online = useOnline();
  const backup = params.get("method") === "backup";
  const [email, setEmail] = useState<string>();
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [expired, setExpired] = useState(false);
  const otpRef = useRef<HTMLInputElement>(null);

  // No password step pending → back to sign-in.
  useEffect(() => {
    pendingSignIn().then(
      (p) => (p ? setEmail(p.email) : router.replace("/sign-in")),
      (e: unknown) => setError(errorText(e)),
    );
  }, [router]);

  const submit = async (value = code) => {
    if (pending || !online) return;
    const valid = backup
      ? /^[A-Z0-9]{4,5}-?[A-Z0-9]{4,5}$/i.test(value.trim())
      : value.length === 6;
    if (!valid)
      return setError(
        backup ? `Enter a backup code like ${BACKUP_SHAPE}.` : "Enter all 6 digits.",
      );
    setPending(true);
    setError(undefined);
    try {
      const r = await authApi.verifyCode(
        backup ? value.replace(/^(\w{4})-?(\w{4})$/, "$1-$2") : value,
        trust,
        backup,
      );
      if (r.status === "ok") {
        if (r.backupLeft !== undefined)
          notify.info(
            `Backup code used. You have ${r.backupLeft} left.`,
            "Generate new ones in Settings → Security.",
          );
        return router.replace(r.to);
      }
      if (r.status === "expired") return setExpired(true);
      if (r.status === "locked")
        return router.replace("/sign-in?reason=locked");
      setCode("");
      setError(
        backup
          ? "That backup code is invalid or already used."
          : `That code didn't work. Check your app and try the newest code.${r.triesLeft === undefined ? "" : ` ${r.triesLeft} ${r.triesLeft === 1 ? "try" : "tries"} left.`}`,
      );
      otpRef.current?.focus();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  return (
    <>
      <AuthHeader
        back={{
          href: "/sign-in",
          label: "Back",
          onClick: () => authApi.signOut(),
        }}
      />
      <AuthIconTile icon={SmartphoneIcon} />
      <AuthTitle
        title={backup ? "Use a backup code" : "Check your authenticator app"}
      >
        {backup
          ? "Enter one of the backup codes you saved when you set up 2-step verification"
          : "Enter the 6-digit code for"}
        {email && !backup ? (
          <strong className="font-medium text-ink"> {email}</strong>
        ) : null}
        .
      </AuthTitle>
      <OfflineNotice />
      {expired ? (
        <Banner
          tone="info"
          className="mb-4"
          action={
            <Button size="sm" variant="outline" asChild>
              <Link href="/sign-in">Sign in again</Link>
            </Button>
          }
        >
          Your sign-in timed out. Enter your password again.
        </Banner>
      ) : null}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormField
          label={backup ? "Backup code" : "Verification code"}
          htmlFor="code"
          error={error}
          helper={
            backup ? "Each code works once." : "Codes change every 30 seconds."
          }
        >
          {backup ? (
            <Input
              id="code"
              autoFocus
              autoComplete="one-time-code"
              placeholder={BACKUP_SHAPE}
              className="font-mono uppercase"
              value={code}
              aria-invalid={!!error}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          ) : (
            <InputOTP
              id="code"
              ref={otpRef}
              maxLength={6}
              autoFocus
              inputMode="numeric"
              pattern="^[0-9]*$"
              autoComplete="one-time-code"
              value={code}
              disabled={pending || expired}
              aria-invalid={!!error}
              aria-describedby={error ? undefined : "code-help"}
              onChange={setCode}
              onComplete={(v: string) => void submit(v)}
              containerClassName="gap-2 max-[380px]:gap-1.5"
            >
              <InputOTPGroup className="gap-2 max-[380px]:gap-1.5">
                {[0, 1, 2].map((i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className={SLOT}
                    aria-invalid={!!error}
                  />
                ))}
              </InputOTPGroup>
              <InputOTPSeparator className="text-ink-5" />
              <InputOTPGroup className="gap-2 max-[380px]:gap-1.5">
                {[3, 4, 5].map((i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className={SLOT}
                    aria-invalid={!!error}
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
          )}
        </FormField>
        <div className="flex items-center gap-2.5 text-sm text-ink-2">
          <Checkbox
            id="trust"
            checked={trust}
            onCheckedChange={(v) => setTrust(v === true)}
          />
          <label htmlFor="trust">Trust this device for 30 days</label>
          <Tooltip>
            <TooltipTrigger
              type="button"
              aria-label="About trusting this device"
              className="rounded-full text-ink-4 hover:text-ink"
            >
              <InfoIcon className="size-4" />
            </TooltipTrigger>
            <TooltipContent className="max-w-60">
              Skip this step on this browser for 30 days. Don&apos;t use on
              shared computers.
            </TooltipContent>
          </Tooltip>
        </div>
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={pending}
          disabled={
            !online ||
            expired ||
            (backup ? code.trim().length < 8 : code.length < 6)
          }
        >
          Verify and continue
        </Button>
        <p className="text-center text-sm text-ink-3">
          {backup ? (
            <>
              Have your phone?{" "}
              <Link
                href="/sign-in/verify"
                replace
                className="font-medium text-brand-ink hover:underline"
                onClick={() => (setCode(""), setError(undefined))}
              >
                Use authenticator app
              </Link>
            </>
          ) : (
            <>
              Can&apos;t use your app?{" "}
              <Link
                href="/sign-in/verify?method=backup"
                replace
                className="font-medium text-brand-ink hover:underline"
                onClick={() => (setCode(""), setError(undefined))}
              >
                Use a backup code
              </Link>
            </>
          )}
        </p>
      </form>
      <div className="mt-5 flex flex-col gap-3 border-t border-divider pt-5">
        <SecurityNote>
          We&apos;ll never ask for this code by phone, SMS or email.
        </SecurityNote>
        <p className="text-xs text-ink-4">
          Lost your device?{" "}
          <ContactAdmin>Contact your administrator</ContactAdmin>.
        </p>
        {!IS_API && process.env.NODE_ENV !== "production" ? (
          <Callout tone="info">
            Demo code <code className="font-mono">{DEMO_OTP}</code> · backup
            codes{" "}
            <code className="font-mono">{DEMO_BACKUP_CODES.join(", ")}</code>.
          </Callout>
        ) : null}
      </div>
    </>
  );
}
