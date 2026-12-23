"use client";

import { useId, useState } from "react";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/form-field";
import { InitialsSquare } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { errorText, notify } from "@/lib/feedback";
import { normalizeRwPhone } from "@/lib/momo";

export type Party = { id: string; name: string; meta?: string };
export type NewParty = { name: string; phone?: string; tin?: string };
export type PartyKind = "tenant" | "customer" | "supplier" | "payee" | "landlord";

/**
 * Searchable party select with "Create …" that opens a short form (name, phone, TIN) and
 * selects the new party. Used by S12 S13 S28 S31 S34 S40 S41.
 */
export function PartyPicker({
  kind,
  parties,
  value,
  onChange,
  onCreate,
  loading,
  id,
  invalid,
  onSearch,
}: {
  kind: PartyKind;
  parties: Party[] | undefined;
  value?: string;
  onChange: (id: string) => void;
  /** Persists the new party and returns it. Omit to hide "Create". */
  onCreate?: (p: NewParty) => Promise<Party>;
  loading?: boolean;
  id?: string;
  invalid?: boolean;
  /** Remote search: `parties` is then the server's result for the typed text. */
  onSearch?: (text: string) => void;
}) {
  const fid = useId();
  const [draft, setDraft] = useState<NewParty | null>(null);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  if (loading || !parties) return <Skeleton className="h-9 w-full rounded-control" />;

  const phoneOk = !draft?.phone || normalizeRwPhone(draft.phone);
  const tinOk = !draft?.tin || /^\d{9}$/.test(draft.tin);
  const nameOk = (draft?.name.trim().length ?? 0) >= 2;
  const save = async () => {
    setTouched(true);
    if (!draft || !onCreate || !nameOk || !phoneOk || !tinOk) return;
    setSaving(true);
    try {
      const p = await onCreate({ name: draft.name.trim(), phone: draft.phone ? (normalizeRwPhone(draft.phone) ?? undefined) : undefined, tin: draft.tin || undefined });
      onChange(p.id);
      notify.success(`${p.name} added as a ${kind}`);
      setDraft(null);
    } catch (e) {
      notify.error(`Couldn't add ${kind}.`, { description: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Combobox
        id={id}
        className={invalid ? "border-danger ring-3 ring-danger/20" : undefined}
        value={value}
        onChange={onChange}
        onSearch={onSearch}
        placeholder={`Choose ${kind}`}
        searchPlaceholder={`Search ${kind}s…`}
        empty={`No ${kind} with that name.`}
        options={parties.map((p) => ({ value: p.id, label: p.name, hint: p.meta, leading: <InitialsSquare name={p.name} className="size-6 rounded-[6px] text-[9px]" /> }))}
        onCreate={onCreate ? (text) => { setTouched(false); setDraft({ name: text }); } : undefined}
      />
      <Modal
        open={draft !== null}
        onOpenChange={(o) => !o && setDraft(null)}
        title={`New ${kind}`}
        description="Add the basics now; you can fill in the rest later."
        footer={
          <>
            <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
            <Button onClick={save} loading={saving}>Add {kind}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <FormField label="Name" htmlFor={`${fid}-name`} required error={touched && !nameOk ? "Enter at least 2 letters" : undefined}>
            <Input id={`${fid}-name`} autoFocus value={draft?.name ?? ""} onChange={(e) => setDraft((d) => ({ ...d!, name: e.target.value }))} />
          </FormField>
          <FormField label="Phone" htmlFor={`${fid}-phone`} error={touched && !phoneOk ? "Enter a Rwandan mobile number, e.g. 0788 123 456" : undefined}>
            <Input id={`${fid}-phone`} inputMode="tel" value={draft?.phone ?? ""} onChange={(e) => setDraft((d) => ({ ...d!, phone: e.target.value }))} placeholder="0788 123 456" />
          </FormField>
          <FormField label="TIN" htmlFor={`${fid}-tin`} helper="9 digits, for invoices and tax" error={touched && !tinOk ? "A TIN has exactly 9 digits" : undefined}>
            <Input id={`${fid}-tin`} inputMode="numeric" value={draft?.tin ?? ""} onChange={(e) => setDraft((d) => ({ ...d!, tin: e.target.value.replace(/\D/g, "").slice(0, 9) }))} />
          </FormField>
        </div>
      </Modal>
    </>
  );
}
