"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { Button } from "@/components/ui/button";
import * as api from "@/data/account";
import { formatDate } from "@/lib/format";
import { useT } from "@/lib/i18n";

/** Saved ways to pay, password, passkeys and signed-in devices. */
export function SecurityAndPayment() {
  const client = useQueryClient();
  const t = useT();
  const security = useQuery({ queryKey: ["account", "security"], queryFn: api.security });
  const methods = useQuery({ queryKey: ["account", "payment-methods"], queryFn: api.paymentMethods });
  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      await client.invalidateQueries({ queryKey: ["account"] });
      toast.success(t(done));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("Something went wrong. Try again."));
    }
  };
  const card = "space-y-3 rounded-card border border-line bg-surface p-4";
  const row = "flex items-center justify-between gap-3 text-sm";
  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-headline">{t("Payment and security")}</h1>

      <section className={card} aria-labelledby="methods">
        <h2 id="methods" className="text-title">{t("Saved payment methods")}</h2>
        <Loadable q={methods}>
          {(items) =>
            items.length ? (
              <ul className="divide-y divide-divider">
                {items.map((m) => (
                  <li key={m.id} className={`${row} py-2`}>
                    <span>
                      {api.methodName(m)}
                      {m.isDefault ? <span className="text-ink-4"> · {t("default")}</span> : null}
                    </span>
                    <Button variant="ghost" size="sm" aria-label={t("Remove {name}", { name: api.methodName(m) })} onClick={() => run(() => api.removePaymentMethod(m.id), "Removed")}>
                      {t("Remove")}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-4">{t("Nothing saved yet.")}</p>
            )
          }
        </Loadable>
        <AutoForm
          key={methods.data?.length}
          fields={[
            { name: "kind", label: "Type", type: "select", required: true, defaultValue: "momo", options: [{ value: "momo", label: "MTN MoMo" }, { value: "airtel", label: "Airtel Money" }, { value: "bank", label: "Bank account" }] },
            { name: "number", label: "Phone or account number", required: true },
            { name: "bank", label: "Bank name (bank accounts only)" },
          ]}
          submit="Save"
          onSubmit={({ kind, number, bank }) => run(() => api.addPaymentMethod({ kind: kind!, number: number!, bank: bank || undefined }), "Saved")}
        />
      </section>

      <Loadable q={security}>
        {(s) => (
          <>
            <section className={card} aria-labelledby="password">
              <h2 id="password" className="text-title">{t("Password")}</h2>
              <p className="text-sm text-ink-3">{t(s.hasPassword ? "You can sign in with your password. A code to your phone always works too." : "Optional. A code to your phone always works.")}</p>
              <AutoForm
                key={String(s.hasPassword)}
                fields={[{ name: "password", label: "New password (10 characters or more)", type: "password", required: true }]}
                submit={s.hasPassword ? "Change password" : "Set password"}
                onSubmit={(v) => run(() => api.setPassword(v.password!), "Password saved")}
              />
              {s.hasPassword ? (
                <Button variant="link" onClick={() => run(() => api.setPassword(null), "Password removed")}>
                  {t("Remove password")}
                </Button>
              ) : null}
            </section>

            <section className={card} aria-labelledby="passkeys">
              <h2 id="passkeys" className="text-title">{t("Passkeys")}</h2>
              <p className="text-sm text-ink-3">{t("Sign in with your fingerprint, face or screen lock.")}</p>
              {s.passkeys.map((p) => (
                <div key={p.id} className={row}>
                  <span>{t("Added {date}", { date: formatDate(p.createdAt, "long") })}</span>
                  <Button variant="ghost" size="sm" onClick={() => run(() => api.removePasskey(p.id), "Removed")}>
                    {t("Remove")}
                  </Button>
                </div>
              ))}
              <Button variant="outline" onClick={() => run(api.addPasskey, "Passkey added")}>
                {t("Add a passkey")}
              </Button>
            </section>

            <section className={card} aria-labelledby="devices">
              <h2 id="devices" className="text-title">{t("Signed-in devices")}</h2>
              {s.devices.map((d) => (
                <div key={d.id} className={row}>
                  <span className="min-w-0">
                    <span className="block truncate">{d.userAgent || t("Unknown device")}</span>
                    <span className="text-ink-4">{d.current ? t("This device") : formatDate(d.lastSignInAt, "datetime")}</span>
                  </span>
                  {d.current ? null : (
                    <Button variant="ghost" size="sm" onClick={() => run(() => api.forgetDevice(d.id), "Signed out")}>
                      {t("Sign out")}
                    </Button>
                  )}
                </div>
              ))}
            </section>
          </>
        )}
      </Loadable>
    </div>
  );
}
