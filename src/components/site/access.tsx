"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import * as account from "@/data/account";
import * as checkout from "@/data/public/checkout";
import { safeNext } from "@/data/auth";
import { Container, EmptyState, PriceTag } from "./primitives";

/** S96: phone, then the one-time code. The same screen claims an account after a guest checkout. */
export function PhoneSignIn() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next")) ?? "/account";
  const [phone, setPhone] = useState<string>();
  const [withPassword, setWithPassword] = useState(false);
  const [error, setError] = useState<string>();
  const t = useT();
  return (
    <Container className="max-w-sm py-16">
      <h1 className="text-headline mb-2">{t(phone ? "Enter the code" : "Sign in")}</h1>
      <p className="mb-6 text-ink-3">{phone ? `${t("We sent a code to")} ${phone}.` : t("Use the phone number you gave PEC.")}</p>
      {phone ? (
        <>
          <AutoForm
            key="code"
            fields={[{ name: "code", label: "6-digit code", required: true }]}
            submit="Sign in"
            onSubmit={async (v) => {
              await account.verifyCode(phone, v.code!.trim());
              router.push(next);
            }}
          />
          <Button variant="link" className="mt-3" onClick={() => setPhone(undefined)}>
            {t("Use another number")}
          </Button>
        </>
      ) : withPassword ? (
        <AutoForm
          key="password"
          fields={[{ name: "phone", label: "Phone", type: "tel", required: true }, { name: "password", label: "Password", type: "password", required: true }]}
          submit="Sign in"
          onSubmit={async (v) => {
            await account.passwordSignIn(v.phone!, v.password!);
            router.push(next);
          }}
        />
      ) : (
        <AutoForm
          key="phone"
          fields={[{ name: "phone", label: "Phone", type: "tel", required: true, placeholder: "+250 7XX XXX XXX" }]}
          submit="Send code"
          onSubmit={async (v) => {
            await account.requestCode(v.phone!);
            setPhone(v.phone);
          }}
        />
      )}
      {phone ? null : (
        <div className="mt-3 flex flex-wrap gap-x-4">
          <Button variant="link" onClick={() => setWithPassword(!withPassword)}>
            {t(withPassword ? "Send me a code instead" : "Use a password")}
          </Button>
          <Button
            variant="link"
            onClick={async () => {
              setError(undefined);
              try {
                await account.passkeySignIn();
                router.push(next);
              } catch (e) {
                setError(e instanceof Error ? e.message : t("That passkey did not work."));
              }
            }}
          >
            {t("Use a passkey")}
          </Button>
          {error ? <p role="alert" className="w-full text-sm text-danger">{error}</p> : null}
        </div>
      )}
    </Container>
  );
}

/** S97: a guest checkout (by cart token): waits for the approval on the phone, then shows the outcome. */
export function PaymentStatus() {
  const { id: token } = useParams<{ id: string }>();
  const next = safeNext(useSearchParams().get("next")) ?? "/";
  const t = useT();
  const q = useQuery({
    queryKey: ["public", "payment", token],
    queryFn: () => checkout.orderStatus(token),
    refetchInterval: (query) => (query.state.data && state(query.state.data) !== "waiting" ? false : 4000),
  });
  return (
    <Container className="max-w-md py-16">
      <Loadable q={q} rows={1}>
        {(o) => {
          if (state(o) === "waiting")
            return (
              <div role="status" className="space-y-4 text-center">
                <Spinner className="mx-auto size-10" />
                <h1 className="text-headline">{t("Approve on your phone")}</h1>
                <p className="text-ink-3">
                  {t("Enter your mobile money PIN when asked.")} <PriceTag amount={o.amount} />
                </p>
                {o.payment?.redirectUrl?.startsWith("https://") ? (
                  <Button asChild>
                    <a href={o.payment.redirectUrl}>{t("Continue to card payment")}</a>
                  </Button>
                ) : null}
              </div>
            );
          if (state(o) === "paid") return <EmptyState title={t("Payment received")} description={t("A receipt is on its way.")} action={<Button asChild><Link href={next}>{t("Continue")}</Link></Button>} />;
          // While the goods are still held, the same order can be paid again.
          if (o.status === "pending")
            return (
              <div className="space-y-4">
                <h1 className="text-headline">{t("Payment did not go through")}</h1>
                <p className="text-ink-3">
                  {t("You have not been charged. Try again:")} <PriceTag amount={o.amount} />
                </p>
                <AutoForm
                  fields={[
                    { name: "method", label: "Pay with", type: "select", required: true, defaultValue: "momo", options: [{ value: "momo", label: "MTN MoMo" }, { value: "airtel", label: "Airtel Money" }, { value: "card", label: "Card" }] },
                    { name: "phone", label: "Phone number", type: "tel", required: true },
                  ]}
                  submit="Pay again"
                  onSubmit={async (v, key) => {
                    await checkout.retryPayment(token, { method: v.method!, phone: v.phone! }, key);
                    await q.refetch();
                  }}
                />
              </div>
            );
          return <EmptyState title={t("This order has lapsed")} description={t("You have not been charged. Please place the order again.")} action={<Button asChild><Link href="/">{t("Start again")}</Link></Button>} />;
        }}
      </Loadable>
    </Container>
  );
}

const state = (o: checkout.OrderStatus) =>
  o.status === "paid" || o.payment?.status === "succeeded" ? "paid" : o.status !== "pending" || (o.payment && !["created", "pending"].includes(o.payment.status)) ? "failed" : "waiting";

/** The staff invitation link: /account/activate?invite=… . A button, so link previews don't use the token up. */
export function Activate() {
  const t = useT();
  const router = useRouter();
  const token = useSearchParams().get("invite");
  if (!token) return <EmptyState title={t("This link is incomplete")} description={t("Ask for a new invitation, or sign in with your phone.")} action={<Button asChild><Link href="/sign-in">{t("Sign in")}</Link></Button>} />;
  return (
    <Container className="max-w-sm py-16">
      <h1 className="text-headline mb-4">{t("Activate your account")}</h1>
      <AutoForm
        fields={[]}
        submit="Activate"
        onSubmit={async () => {
          await account.activate(token);
          router.replace("/account");
        }}
      />
    </Container>
  );
}
