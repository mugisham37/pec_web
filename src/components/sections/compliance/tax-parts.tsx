"use client";

import {
  CheckIcon,
  CircleCheckIcon,
  ClockIcon,
  FileTextIcon,
} from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { MoneyField } from "@/components/ui/money-field";
import { ToggleRow } from "@/components/ui/rows";
import { Textarea } from "@/components/ui/textarea";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { complianceApi, useQuery } from "@/data/api";
import { stageFile } from "@/data/remote/upload";
import { fileReturnErrors, type FileReturnInput } from "@/data/api/compliance";
import { today } from "@/data/clock";
import {
  TAX_LABEL,
  taxPeriodLabel,
  type TaxState,
} from "@/data/selectors/compliance";
import type { TaxReturn } from "@/domain/compliance";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { LedgerPaymentModal } from "@/components/sections/shared/payments";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";

const MAX_UPLOAD = 20 * 1024 * 1024;

/** Filed = neutral with a check; Paid = success; open returns say Draft / Ready / Not filed / Overdue. */
export function TaxFiledChip({ r, state }: { r: TaxReturn; state: TaxState }) {
  if (r.paidAt) return <TaxPaidChip r={r} />;
  if (r.filedAt)
    return (
      <Chip tone="neutral">
        <CheckIcon className="size-3" /> Filed {formatDate(r.filedAt)}
      </Chip>
    );
  if (state === "overdue")
    return (
      <Chip tone="danger">
        <ClockIcon className="size-3" /> Overdue
      </Chip>
    );
  if (r.readyAt)
    return (
      <Chip tone="info">
        <CircleCheckIcon className="size-3" /> Ready
      </Chip>
    );
  if (
    r.type === "vat" ||
    r.type === "paye" ||
    r.type === "rssb" ||
    r.type === "wht"
  )
    return <Chip tone="neutral">Draft</Chip>;
  return <Chip tone="warning">Not filed</Chip>;
}
export function TaxPaidChip({ r }: { r: TaxReturn }) {
  return r.paidAt ? (
    <Chip tone="success">
      <CircleCheckIcon className="size-3" /> Paid {formatDate(r.paidAt)}
    </Chip>
  ) : (
    <span className="text-ink-5" aria-label="Not paid">
      —
    </span>
  );
}

/** Bank/MoMo accounts that can pay RRA, with balances. */
function useAccountOptions() {
  const q = useQuery(() => complianceApi.getPayAccounts(), []);
  return (q.data ?? []).map((a) => ({ value: a.id, label: `${a.name} · ${formatRWF(a.balance)}` }));
}

/**
 * "Mark filed" / "Record as filed…": RRA reference, filed date, amount, acknowledgement upload, paid now?
 * Used by S48 register rows and S49.
 */
export function MarkFiledModal({
  taxReturn,
  open,
  onOpenChange,
}: {
  taxReturn: TaxReturn | undefined;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const accounts = useAccountOptions();
  const hub = useQuery(() => complianceApi.getTaxesHub(), []);
  const row = hub.data?.rows.find((r) => r.taxReturn.id === taxReturn?.id);
  const expected = row?.expected;
  const estimate = row?.amount;
  const blank = (): Omit<FileReturnInput, "id"> => ({
    filedAt: today(),
    reference: "",
    amount: estimate ?? 0,
    ackFile: "",
    paidNow: false,
    accountId: accounts[0]?.value,
    note: "",
  });
  const [f, setF] = useState(blank);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string>();
  // The amount arrives with the hub, so prefill only once it is here.
  if (taxReturn && row && taxReturn.id !== lastId) {
    setLastId(taxReturn.id);
    setF(blank());
    setShown(false);
  }
  if (!taxReturn) return null;
  const name = `${TAX_LABEL[taxReturn.type]} ${taxPeriodLabel(taxReturn.period)}`;
  const errors = fileReturnErrors({ id: taxReturn.id, ...f }, expected);
  const err = (k: keyof FileReturnInput) => (shown ? errors[k] : undefined);
  const submit = async () => {
    setShown(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      const r = await complianceApi.markTaxFiled({ id: taxReturn.id, ...f });
      notify.success(
        r.status === "paid"
          ? `${name} marked filed and paid`
          : `${name} marked filed`,
        r.status === "paid"
          ? undefined
          : "Upload the payment receipt when paid.",
      );
      onOpenChange(false);
    } catch (e) {
      notify.error(`Couldn't record ${name}.`, { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Mark ${name} filed`}
      description="Record what you filed on the RRA portal. The amount is frozen once filed."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy
              ? "Saving…"
              : f.paidNow
                ? "Mark filed and paid"
                : "Mark filed"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="RRA acknowledgement no."
            htmlFor="ack-ref"
            required
            error={err("reference")}
          >
            <Input
              id="ack-ref"
              value={f.reference}
              placeholder="ACK-2026-12-58831"
              onChange={(e) => setF({ ...f, reference: e.target.value })}
            />
          </FormField>
          <FormField label="Filed on" required error={err("filedAt")}>
            <IsoDatePicker
              value={f.filedAt}
              onChange={(v) => setF({ ...f, filedAt: v })}
            />
          </FormField>
        </div>
        <FormField
          label="Amount declared (RWF)"
          required
          error={err("amount")}
          helper={
            expected !== undefined
              ? `Worksheet: ${formatRWF(expected)} RWF`
              : estimate !== undefined
                ? `Last return: ${formatRWF(estimate)} RWF`
                : "Not calculated by PEC — enter it from RRA"
          }
        >
          <MoneyField
            value={f.amount}
            onChange={(v) => setF({ ...f, amount: v ?? 0 })}
            aria-label="Amount declared"
          />
        </FormField>
        {expected !== undefined && f.amount !== expected ? (
          <FormField
            label="Why the difference?"
            htmlFor="file-note"
            required
            error={err("note")}
          >
            <Textarea
              id="file-note"
              value={f.note}
              rows={2}
              onChange={(e) => setF({ ...f, note: e.target.value })}
            />
          </FormField>
        ) : null}
        <FormField label="Acknowledgement PDF" required error={err("ackFile")}>
          {f.ackFile ? (
            <div className="flex items-center gap-2 rounded-control border border-line px-3 py-2 text-sm">
              <FileTextIcon className="size-4 text-ink-4" />
              <span className="min-w-0 flex-1 truncate">{f.ackFile}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setF({ ...f, ackFile: "" })}
              >
                Remove
              </Button>
            </div>
          ) : (
            <UploadDropzone
              compact
              multiple={false}
              accept="application/pdf,image/*"
              maxSize={MAX_UPLOAD}
              hint="PDF or photo, up to 20 MB"
              onFiles={(fs) => fs[0] && setF({ ...f, ackFile: stageFile(fs[0]) })}
              onReject={() =>
                notify.error("Upload failed — file larger than 20 MB")
              }
            />
          )}
        </FormField>
        <ToggleRow
          id="paid-now"
          label="Already paid"
          description="Books the payment from the account below."
          checked={f.paidNow}
          onCheckedChange={(v) => setF({ ...f, paidNow: v })}
        />
        {f.paidNow ? (
          <FormField label="Paid from" error={err("accountId")}>
            <SimpleSelect
              value={f.accountId ?? ""}
              onChange={(v) => setF({ ...f, accountId: v })}
              options={accounts}
              aria-label="Paid from"
            />
          </FormField>
        ) : null}
      </div>
    </Modal>
  );
}

/** Pays a filed return and attaches the RRA payment receipt. */
export function PayReturnModal({
  taxReturn,
  open,
  onOpenChange,
}: {
  taxReturn: TaxReturn | undefined;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const accounts = useAccountOptions();
  if (!taxReturn) return null;
  const name = `${TAX_LABEL[taxReturn.type]} ${taxPeriodLabel(taxReturn.period)}`;
  return (
    <LedgerPaymentModal
      key={taxReturn.id}
      open={open}
      onOpenChange={onOpenChange}
      title={`Pay ${name}`}
      description={`${formatRWF(taxReturn.filedAmount ?? 0)} RWF to ${taxReturn.type === "rssb" ? "RSSB" : "RRA"} · ref ${taxReturn.acknowledgement ?? taxReturn.ref}`}
      amount={taxReturn.filedAmount ?? 0}
      account={accounts}
      proof={{ required: true }}
      onSubmit={async (p) => {
        await complianceApi.payTaxReturn(taxReturn.id, p.accountId!, p.proof!);
        notify.success(
          "Payment proof attached",
          `${name} paid · ${formatRWF(taxReturn.filedAmount ?? 0)} RWF`,
        );
        onOpenChange(false);
      }}
    >
      <Callout tone="info">
        The payment is booked to the tax liability account and shows in the
        bank reconciliation.
      </Callout>
    </LedgerPaymentModal>
  );
}
