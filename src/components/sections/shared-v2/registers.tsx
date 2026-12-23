"use client";

import { useState } from "react";
import { AutoForm } from "@/components/blocks/auto-form";
import { PageHeader } from "@/components/blocks/entity-header";
import { http } from "@/data/http/client";
import { Grid, Panel, Run, Show, day, money, post } from "./kit";

type Cit = { income: { code: string; amount: string }[]; expenses: { code: string; amount: string }[]; rateBps: number; profit: string; charge: string; prepaid: string; balance: string; booked: string };
type Property = { propertyId: string; name: string; district: string; sector: string; assessedValue: string | null; rateBps: number | null; amount: string | null; dueDate: string | null; paidAt: string | null };
type Certificate = { id: string; ref: string; supplierName: string; period: string; base: string; amount: string; issuedAt: string };

export function TaxRegisters() {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const sum = (l: { amount: string }[]) => l.reduce((s, x) => s + Number(x.amount), 0);
  return (
    <div className="space-y-5">
      <PageHeader
        back={{ href: "/taxes", label: "Taxes" }}
        title="Provisions and registers"
        actions={<input type="number" aria-label="Year" min={2000} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-9 w-28 rounded-control border border-input px-3 text-sm" />}
      />
      <Panel title="Corporate income tax provision" actions={<Run label="Book provision" done="Booked" run={() => post(`/taxes/cit/${year}/provision`)} />}>
        <Show<Cit> url={`/taxes/cit/${year}`}>
          {(c) => (
            <>
              <Grid
                head={["", "RWF"]}
                empty=""
                rows={[
                  ["Income", money(sum(c.income))],
                  ["Expenses", money(sum(c.expenses))],
                  ["Accounting profit", money(c.profit)],
                  [`Charge at ${c.rateBps / 100}%`, money(c.charge)],
                  ["Booked", money(c.booked)],
                  ["Prepayments paid", money(c.prepaid)],
                  ["Balance to pay", money(c.balance)],
                ].map(([k, v]) => ({ key: String(k), cells: [k, v] }))}
              />
              <p className="mt-2 text-xs text-ink-4">Accounting profit from the ledger. Tax adjustments and losses carried forward are for your accountant.</p>
            </>
          )}
        </Show>
      </Panel>
      <Panel title="District property tax register">
        <Show<{ items: Property[] }> url={`/taxes/property/${year}`}>
          {({ items }) => (
            <>
              <Grid
                head={["District", "Property", "Assessed", "Rate", "Tax", "Due", "Paid"]}
                empty="No properties yet."
                rows={items.map((p) => ({ key: p.propertyId, cells: [p.district, p.name, money(p.assessedValue), p.rateBps === null ? "–" : `${p.rateBps / 100}%`, money(p.amount), day(p.dueDate), p.amount === null ? "Not assessed" : p.paidAt ? day(p.paidAt) : "Unpaid"] }))}
              />
              {items.length ? (
                <AutoForm
                  className="mt-4 max-w-md"
                  fields={[
                    { name: "propertyId", label: "Property", type: "select", required: true, options: items.map((p) => ({ value: p.propertyId, label: p.name })) },
                    { name: "assessedValue", label: "Assessed value (RWF)", type: "number", required: true },
                    { name: "rate", label: "Rate (%)", required: true, placeholder: "1.0" },
                    { name: "dueDate", label: "Due", type: "date", required: true },
                    { name: "paidAt", label: "Paid on", type: "date" },
                    { name: "reference", label: "Receipt reference" },
                  ]}
                  submit="Save assessment"
                  onSubmit={async (v) => {
                    await http.put("/taxes/property", { propertyId: v.propertyId, year, assessedValue: v.assessedValue, rateBps: Math.round(Number(v.rate) * 100), dueDate: v.dueDate, paidAt: v.paidAt || null, reference: v.reference || null });
                  }}
                />
              ) : null}
            </>
          )}
        </Show>
      </Panel>
      <Panel title="Withholding certificates">
        <Show<{ items: Certificate[] }> url="/taxes/wht-certificates">
          {({ items }) => <Grid head={["Ref", "Supplier", "Month", "Before tax", "Withheld", "Issued"]} empty="Certificates are issued from the withholding return." rows={items.map((c) => ({ key: c.id, cells: [c.ref, c.supplierName, c.period, money(c.base), money(c.amount), day(c.issuedAt)] }))} />}
        </Show>
      </Panel>
    </div>
  );
}
