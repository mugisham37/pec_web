"use client";

/** S158: company plans, invoices and the grace period. Off until switched on here. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { EmptyState } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { companies as listCompanies } from "@/data/platform";
import * as api from "@/data/platform/billing";
import { formatDate, formatRWF } from "@/lib/format";

const card = "space-y-3 rounded-card border border-line bg-surface p-4";
const PLANS = ["standard", "trial", "enterprise"];

export function Billing() {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ["admin", "billing", "settings"], queryFn: api.billingSettings });
  const plans = useQuery({ queryKey: ["admin", "billing", "plans"], queryFn: api.billingPlans });
  const invoices = useQuery({ queryKey: ["admin", "billing", "invoices"], queryFn: api.billingInvoices });
  // shortcut: the first page of companies; search here once there are more than a screenful.
  const companies = useQuery({ queryKey: ["admin", "billing", "companies"], queryFn: () => listCompanies() });
  const [paying, setPaying] = useState<string>();
  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      await client.invalidateQueries({ queryKey: ["admin"] });
      toast.success(done);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't work.");
    }
  };
  return (
    <div className="space-y-6">
      <h1 className="text-headline">Company billing</h1>

      <section className={card} aria-labelledby="settings">
        <h2 id="settings" className="text-title">Settings</h2>
        <Loadable q={settings}>
          {(s) => (
            <Loadable q={companies}>
              {(c) => (
                <AutoForm
                  className="max-w-md"
                  key={JSON.stringify(s)}
                  fields={[
                    { name: "enabled", label: "Bill companies every month", type: "checkbox", defaultValue: s.enabled ? "yes" : undefined },
                    { name: "billingCompanyId", label: "Company that collects the money (its payment providers and books)", type: "select", defaultValue: s.billingCompanyId ?? "", options: c.items.map((x) => ({ value: x.id, label: x.name })) },
                    { name: "graceDays", label: "Days of grace after the due date before access stops", type: "number", required: true, defaultValue: String(s.graceDays) },
                  ]}
                  submit="Save"
                  onSubmit={(v) => run(() => api.saveBillingSettings({ enabled: !!v.enabled, billingCompanyId: v.billingCompanyId || null, graceDays: Number(v.graceDays) }), "Saved")}
                />
              )}
            </Loadable>
          )}
        </Loadable>
      </section>

      <section className={card} aria-labelledby="plans">
        <h2 id="plans" className="text-title">Plans</h2>
        <Loadable q={plans}>
          {(list) => (
            <ul className="divide-y divide-divider text-sm">
              {list.map((p) => (
                <li key={p.code} className="flex justify-between py-2">
                  <span>{p.name} ({p.code}){p.active ? "" : " · not billed"}</span>
                  <span className="tabular-nums">{formatRWF(Number(p.monthly), true)} / month</span>
                </li>
              ))}
            </ul>
          )}
        </Loadable>
        <AutoForm
          className="max-w-md"
          fields={[
            { name: "code", label: "Plan", type: "select", required: true, options: PLANS },
            { name: "name", label: "Name", required: true },
            { name: "monthly", label: "Monthly price (RWF)", type: "number", required: true },
            { name: "active", label: "Bill companies on this plan", type: "checkbox", defaultValue: "yes" },
          ]}
          submit="Save plan"
          onSubmit={(v) => run(() => api.saveBillingPlan({ code: v.code!, name: v.name!, monthly: Number(v.monthly), active: !!v.active }), "Plan saved")}
        />
      </section>

      <section className={card} aria-labelledby="invoices">
        <div className="flex items-center justify-between gap-3">
          <h2 id="invoices" className="text-title">Invoices</h2>
          <Button variant="outline" onClick={() => run(api.runBilling, "Invoices and access are up to date")}>Run now</Button>
        </div>
        <Loadable q={invoices}>
          {(list) =>
            list.length ? (
              <ul className="divide-y divide-divider text-sm">
                {list.map((i) => (
                  <li key={i.id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className="font-medium">{i.company}</span> · {i.ref} · {i.period}
                        <span className="block text-ink-4">Due {formatDate(i.dueOn, "long")}{i.companyStatus === "suspended" ? " · company suspended" : ""}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">{formatRWF(Number(i.amount), true)}</span>
                        <Badge variant="neutral">{i.status}</Badge>
                        {i.status === "issued" ? (
                          <>
                            <Button size="sm" variant="outline" aria-expanded={paying === i.id} onClick={() => setPaying(paying === i.id ? undefined : i.id)}>Request payment</Button>
                            <Button size="sm" variant="ghost" onClick={() => confirm(`Void ${i.ref}?`) && void run(() => api.voidInvoice(i.id), "Voided")}>Void</Button>
                          </>
                        ) : null}
                      </span>
                    </div>
                    {paying === i.id ? (
                      <AutoForm
                        className="max-w-md"
                        fields={[
                          { name: "method", label: "Pay with", type: "select", required: true, defaultValue: "momo", options: [{ value: "momo", label: "MTN MoMo" }, { value: "airtel", label: "Airtel Money" }] },
                          { name: "phone", label: "Phone to charge", type: "tel", required: true },
                        ]}
                        submit="Send request"
                        onSubmit={async (v) => {
                          await run(() => api.requestInvoicePayment(i.id, { method: v.method!, phone: v.phone! }), "Request sent to the phone");
                          setPaying(undefined);
                        }}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No invoices yet" />
            )
          }
        </Loadable>
      </section>
    </div>
  );
}
