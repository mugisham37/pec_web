"use client";

import { FormField } from "@/components/ui/form-field";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { financeApi, useQuery } from "@/data/api";
import { IS_API } from "@/data/api/source";
import type { PaymentMethod } from "@/domain/common";

const kindFor = (m: PaymentMethod) => (m === "momo" || m === "airtel" ? "momo" : m === "cash" ? "cash" : "bank");

/**
 * Api mode: which company account the money moves through, limited to the method's kind. `undefined`
 * leaves it to the server. Callers clear it when the method changes. Hidden in demo, or without access.
 */
export function AccountPicker({ method, value, onChange }: { method: PaymentMethod; value: string | undefined; onChange: (id: string | undefined) => void }) {
  const q = useQuery(async () => (IS_API ? (await financeApi.getAccounts()).rows : []), []);
  const options = (q.data ?? []).filter((r) => r.account.kind === kindFor(method));
  if (!options.length) return null;
  return (
    <FormField label="Account">
      <SimpleSelect
        aria-label="Account"
        value={value ?? "auto"}
        onChange={(v) => onChange(v === "auto" ? undefined : v)}
        options={[{ value: "auto", label: "Auto (default for method)" }, ...options.map((r) => ({ value: r.account.id, label: `${r.account.institution} – ${r.account.name}` }))]}
      />
    </FormField>
  );
}
