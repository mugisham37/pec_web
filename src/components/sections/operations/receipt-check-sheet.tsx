"use client";

import { CheckIcon, FileQuestionIcon } from "lucide-react";
import { useState } from "react";
import { ReadFieldRow } from "@/components/blocks/mobile";
import { ResponsiveSheet } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner } from "@/components/ui/feedback";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type { ReceiptFields } from "@/data/api/receipts";
import type { ReceiptLine } from "@/data/selectors/receipts";
import { formatDate, formatRWF } from "@/lib/format";
import {
  canSaveReceipt,
  formatTin,
  validateReceipt,
  vatInside,
  type ReceiptContext,
  type ReceiptField,
} from "@/lib/receipt";
import type { ReadResult } from "@/lib/receipt-reader";

type Form = {
  vendor: string;
  tin: string;
  ebm: string;
  date: string;
  total: string;
  vat: string;
};
const num = (s: string) => (s.trim() ? Number(s.replace(/[^\d]/g, "")) : NaN);
const fromRead = (r: ReadResult): Form => ({
  vendor: r.vendor ?? "",
  tin: r.tin ?? "",
  ebm: r.ebm ?? "",
  date: r.date ?? "",
  total: r.total ? String(r.total) : "",
  vat: r.vat ? String(r.vat) : "",
});

/**
 * S64 "Check the receipt": what the reader found, each field editable, validity badges, match to a line.
 * Sheet over the camera on phone, modal from md. Unreadable → empty fields + "Type it".
 */
export function ReceiptCheckSheet({
  open,
  onOpenChange,
  photoUrl,
  result,
  lines,
  line: initialLine,
  payeeTin,
  ctxFor,
  onSave,
  onRetake,
  saving,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  photoUrl?: string;
  /** null while reading. */
  result: ReadResult | null;
  lines: ReceiptLine[];
  line: number;
  /** The request's payee TIN: "Matches supplier" compares against this, not the receipt itself. */
  payeeTin?: string;
  ctxFor: (line: number) => ReceiptContext;
  onSave: (f: Omit<ReceiptFields, "source">) => void;
  onRetake: () => void;
  saving?: boolean;
}) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      dismissible={!saving}
      size="md"
      title="Check the receipt"
      description={
        result === null ? (
          "Reading receipt…"
        ) : result.confidence > 0 ? (
          <span className="inline-flex items-center gap-1 text-success">
            <CheckIcon className="size-3.5" aria-hidden /> Read from receipt ·
            tap a field to fix it
          </span>
        ) : (
          "Type the details from the receipt."
        )
      }
      headerExtra={
        photoUrl ? (
          <div className="mt-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- object URL */}
            <img
              src={photoUrl}
              alt="Receipt photo"
              className="h-12 w-10 rounded-[8px] border border-line object-cover shadow-sm"
            />
            <button
              type="button"
              onClick={onRetake}
              className="min-h-12 px-1 text-sm font-medium text-brand-ink hover:underline md:min-h-8"
            >
              Retake
            </button>
          </div>
        ) : null
      }
    >
      {result === null ? (
        <div
          role="status"
          className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm text-ink-3"
        >
          <Spinner className="size-6 text-brand" /> Reading receipt…
        </div>
      ) : (
        // key: a new read resets the form
        <CheckForm
          key={photoUrl ?? "typed"}
          {...{ result, lines, initialLine, payeeTin, ctxFor, onSave, saving }}
        />
      )}
    </ResponsiveSheet>
  );
}

function CheckForm({
  result,
  lines,
  initialLine,
  payeeTin,
  ctxFor,
  onSave,
  saving,
}: {
  result: ReadResult;
  lines: ReceiptLine[];
  initialLine: number;
  payeeTin?: string;
  ctxFor: (line: number) => ReceiptContext;
  onSave: (f: Omit<ReceiptFields, "source">) => void;
  saving?: boolean;
}) {
  const read = fromRead(result);
  const [f, setF] = useState<Form>(read);
  const [line, setLine] = useState(initialLine);
  const [other, setOther] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (k: keyof Form) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const edited = (k: keyof Form) => f[k] !== read[k] && read[k] !== "";
  const conf = (k: keyof Form) => (read[k] ? result.confidence : undefined);

  const total = num(f.total);
  const tin = f.tin.replace(/\s/g, "");
  const ebm = other ? "" : f.ebm.trim().toUpperCase();
  const vat = num(f.vat);
  const issues = validateReceipt(
    {
      total: Number.isNaN(total) ? 0 : total,
      date: f.date || "0000-00-00",
      tin: tin || undefined,
      ebm: ebm || undefined,
      vat: other || Number.isNaN(vat) ? undefined : vat,
    },
    ctxFor(line),
  );
  const missing: Partial<Record<ReceiptField | "vendor", string>> = {
    ...(!f.vendor.trim() && { vendor: "Who issued the receipt?" }),
    ...(!f.date && { date: "Type the date on the receipt" }),
  };
  const err = (k: ReceiptField | "vendor") =>
    tried || f[k] !== ""
      ? (missing[k] ?? issues.find((i) => i.field === k)?.message)
      : undefined;
  const ok = canSaveReceipt(issues) && !Object.keys(missing).length;
  const l = lines[line];
  const exact = l && total === l.amount;
  const save = () => {
    setTried(true);
    if (!ok) return;
    onSave({
      line,
      vendor: f.vendor,
      amount: total,
      date: f.date,
      tin: tin || undefined,
      ebm: ebm || undefined,
      vat: other || Number.isNaN(vat) ? undefined : vat,
      readConfidence: result.confidence,
      proofKind: other ? "other" : ebm ? "ebm" : "other",
    });
  };

  return (
    <div className="flex flex-col gap-4 pb-1">
      {result.confidence === 0 ? (
        <Banner tone="warning">
          We couldn&apos;t read this receipt. Retake it in better light, or type
          the details.
        </Banner>
      ) : null}
      {other ? (
        <Banner
          tone="info"
          action={
            <Button size="sm" variant="ghost" onClick={() => setOther(false)}>
              It&apos;s an EBM receipt
            </Button>
          }
        >
          Other proof: Finance can accept it, but VAT can&apos;t be claimed.
        </Banner>
      ) : null}
      <div className="overflow-hidden rounded-card border border-line">
        <ReadFieldRow
          label="Supplier"
          value={f.vendor}
          onChange={set("vendor")}
          confidence={conf("vendor")}
          edited={edited("vendor")}
          error={err("vendor")}
        />
        <ReadFieldRow
          label="TIN"
          value={f.tin}
          display={formatTin(tin)}
          inputMode="numeric"
          onChange={set("tin")}
          confidence={conf("tin")}
          edited={edited("tin")}
          error={err("tin")}
          placeholder="9 digits (optional)"
          status={
            tin && payeeTin
              ? tin === payeeTin
                ? { tone: "success", text: "Matches supplier" }
                : { tone: "warning", text: "Not the payee's TIN" }
              : undefined
          }
        />
        {!other ? (
          <ReadFieldRow
            label="EBM number"
            value={f.ebm}
            onChange={set("ebm")}
            confidence={conf("ebm")}
            edited={edited("ebm")}
            error={err("ebm")}
            placeholder="SDC-0000-000000"
            status={
              ebm && !issues.some((i) => i.field === "ebm")
                ? { tone: "success", text: "Valid format" }
                : undefined
            }
          />
        ) : null}
        <ReadFieldRow
          label="Date"
          value={f.date}
          display={f.date ? formatDate(f.date, "medium") : undefined}
          onChange={set("date")}
          confidence={conf("date")}
          edited={edited("date")}
          error={err("date")}
          placeholder="YYYY-MM-DD"
        />
        <ReadFieldRow
          label="Total"
          value={f.total}
          display={Number.isNaN(total) ? undefined : formatRWF(total, true)}
          inputMode="numeric"
          onChange={set("total")}
          confidence={conf("total")}
          edited={edited("total")}
          error={err("total")}
        />
        {!other ? (
          <ReadFieldRow
            label="VAT (18% incl.)"
            value={f.vat}
            display={Number.isNaN(vat) ? undefined : formatRWF(vat, true)}
            inputMode="numeric"
            onChange={set("vat")}
            confidence={conf("vat")}
            edited={edited("vat")}
            placeholder={
              Number.isNaN(total)
                ? "Type it"
                : `${formatRWF(vatInside(total))} expected`
            }
            error={err("vat")}
            status={
              ebm &&
              !Number.isNaN(vat) &&
              !issues.some((i) => i.field === "vat")
                ? { tone: "neutral", text: "18% · claimable" }
                : undefined
            }
          />
        ) : null}
      </div>

      <div className="rounded-card border border-line p-4">
        <p className="mb-2 text-xs font-medium tracking-wide text-ink-4 uppercase">
          Match to line
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select
            value={String(line)}
            onValueChange={(v) => setLine(Number(v))}
          >
            <SelectTrigger
              className="min-h-12 w-full min-w-0 md:min-h-9"
              aria-label="Line this receipt covers"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {lines.map((x) => (
                <SelectItem key={x.index} value={String(x.index)}>
                  {x.name} · {formatRWF(x.amount)}
                  {x.receipts.length ? " · has receipt" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {Number.isNaN(total) ? null : exact ? (
            <Chip tone="success" className="self-start sm:self-auto">
              <CheckIcon className="size-3" aria-hidden /> Exact match
            </Chip>
          ) : (
            <Chip tone="warning" className="self-start sm:self-auto">
              Check line
            </Chip>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Button
          className="min-h-12 w-full md:min-h-10"
          loading={saving}
          onClick={save}
        >
          Save receipt
        </Button>
        {tried && !ok ? (
          <p role="alert" className="text-center text-xs text-danger">
            Fix the highlighted fields first.
          </p>
        ) : null}
        {!other ? (
          <Button
            variant="link"
            className="min-h-12 md:min-h-9"
            onClick={() => setOther(true)}
          >
            <FileQuestionIcon /> Not a receipt? Add as other proof
          </Button>
        ) : null}
      </div>
    </div>
  );
}
