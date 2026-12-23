"use client";

import { ArrowLeftIcon, PrinterIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan } from "@/components/auth/session";
import { PaperDocument, QrCode } from "@/components/blocks/documents";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { ErrorState, NotFoundState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Logo } from "@/components/ui/identity";
import { PrintLayout } from "@/components/shell/layouts";
import { Textarea } from "@/components/ui/textarea";
import { realEstateApi, useQuery, type ApiError } from "@/data/api";
import type { Receipt } from "@/data/selectors";
import { METHOD_LABEL } from "@/components/sections/shared/payments";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { maskPhone } from "./unit-panel";

/** The printable rent receipt (A4). Used by the receipt page and /print/receipts/[ref]. */
export function RentReceipt({
  r,
  company,
}: {
  r: Receipt;
  company: { name: string; tin: string; address: string };
}) {
  return (
    <PaperDocument className="flex flex-col gap-6 print:aspect-auto">
      <header className="flex items-start justify-between gap-4">
        <div>
          <Logo />
          <div className="mt-2 text-xs text-ink-4">
            {company.name} · TIN {company.tin}
            <br />
            {company.address}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xl font-semibold">Rent receipt</div>
          <div className="font-mono text-sm">{r.ref}</div>
          <div className="text-xs text-ink-4">
            {formatDate(r.paidAt, "long")}
          </div>
        </div>
      </header>
      <section className="grid gap-6 border-y border-line py-4 sm:grid-cols-2">
        <div>
          <div className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
            Received from
          </div>
          <div className="mt-1 font-semibold">{r.tenant.name}</div>
          <div className="text-ink-3">
            {maskPhone(r.payerPhone ?? r.tenant.contact.phone) ?? ""}
          </div>
        </div>
        <div>
          <div className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
            For
          </div>
          <div className="mt-1 font-semibold">
            {r.property.name} · {r.unit.label}
          </div>
          <div className="text-ink-3">Lease {r.lease.ref}</div>
        </div>
      </section>
      <table className="w-full">
        <thead className="text-xs text-ink-4">
          <tr className="border-b border-line">
            <th className="py-2 text-left font-medium">Description</th>
            <th className="py-2 text-right font-medium">Amount (RWF)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider tabular-nums">
          {r.lines.map((l) => (
            <tr key={l.id}>
              <td className="py-2">{l.label}</td>
              <td className="py-2 text-right">{formatRWF(l.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink text-base font-semibold">
            <td className="py-2">Total received</td>
            <td className="py-2 text-right tabular-nums">
              {formatRWF(r.total, true)}
            </td>
          </tr>
        </tfoot>
      </table>
      <section className="grid grid-cols-2 gap-x-6 gap-y-1 text-[13px]">
        <span className="text-ink-4">Method</span>
        <span>{METHOD_LABEL[r.method]}</span>
        <span className="text-ink-4">Reference</span>
        <span className="font-mono">{r.reference || "–"}</span>
        <span className="text-ink-4">Balance after this payment</span>
        <span className="font-semibold">{formatRWF(r.balanceAfter, true)}</span>
        {r.note ? (
          <>
            <span className="text-ink-4">Note</span>
            <span>{r.note}</span>
          </>
        ) : null}
      </section>
      <footer className="mt-auto flex items-end justify-between gap-4 border-t border-line pt-4 text-xs text-ink-4">
        <p>
          Residential rent is exempt from VAT. Keep this receipt as proof of
          payment.
          <br />
          {r.landlord
            ? `Collected by PEC on behalf of ${r.landlord.name}.`
            : null}
        </p>
        <QrCode
          value={`PEC:${r.ref}:${r.total}`}
          size={72}
          label={`Verify ${r.ref}`}
        />
      </footer>
    </PaperDocument>
  );
}

/** /real-estate/rent/payments/[ref]: the receipt with Print and (Finance) Reverse. */
export function ReceiptPage({ paymentRef }: { paymentRef: string }) {
  const company = useQuery(() => realEstateApi.getLetterhead(), []).data;
  const router = useRouter();
  const q = useQuery(() => realEstateApi.getReceipt(paymentRef), [paymentRef]);
  const canReverse = useCan("transactions", "approve");
  const [reverse, setReverse] = useState(false);
  const [reason, setReason] = useState("");
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This payment doesn't exist or was reversed."
        action={
          <Button asChild variant="outline">
            <Link href="/real-estate/rent">Back to rent</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the receipt"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  const r = q.data;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/real-estate/properties/${r.property.slug}?unit=${encodeURIComponent(r.unit.label)}`}
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> {r.property.name} ·{" "}
            {r.unit.label}
          </Link>
          <h1 className="flex flex-wrap items-center gap-3 text-[24px] font-semibold md:text-[30px]">
            {formatRWF(r.total, true)}{" "}
            <Chip tone="success" dot>
              Received
            </Chip>
          </h1>
          <p className="text-sm text-ink-4">
            {r.tenant.name} · {formatDate(r.paidAt, "medium")} ·{" "}
            {METHOD_LABEL[r.method]}
          </p>
        </div>
        <div className="flex gap-2">
          {canReverse ? (
            <Button variant="destructive" onClick={() => setReverse(true)}>
              <Undo2Icon /> Reverse
            </Button>
          ) : null}
          <Button asChild>
            <Link href={`/print/receipts/${r.ref}`} target="_blank">
              <PrinterIcon /> Print
            </Link>
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-card bg-sunken p-3 md:p-8">
        <div className="md:min-w-[560px]">
          {company ? <RentReceipt r={r} company={company} /> : null}
        </div>
      </div>
      <ConfirmDialog
        open={reverse}
        onOpenChange={setReverse}
        danger
        title={`Reverse payment ${r.ref}?`}
        description={`${formatRWF(r.total, true)} goes back to owed on ${r.unit.label} and the bank entry is removed. Type the reference to confirm.`}
        confirmText={r.ref}
        confirmLabel="Reverse payment"
        onConfirm={async () => {
          try {
            await realEstateApi.reverseReceipt(r.ref, reason);
            notify.success(`Payment ${r.ref} reversed.`);
            router.push(
              `/real-estate/properties/${r.property.slug}?unit=${encodeURIComponent(r.unit.label)}`,
            );
          } catch (e) {
            notify.error("Couldn't reverse the payment.", {
              description: errorText(e),
            });
          }
        }}
      >
        <Textarea
          aria-label="Reason"
          placeholder="Reason (kept in the audit log)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
        />
      </ConfirmDialog>
    </div>
  );
}

/** Bare printable receipt for /print/receipts/[ref]. */
export function PrintReceipt({ paymentRef }: { paymentRef: string }) {
  const company = useQuery(() => realEstateApi.getLetterhead(), []).data;
  const q = useQuery(() => realEstateApi.getReceipt(paymentRef), [paymentRef]);
  if (q.error && !q.data)
    return <ErrorState title="Couldn't load the receipt" description={errorText(q.error)} onRetry={q.retry} />;
  if (!q.data) return <LinesSkeleton rows={8} />;
  return (
    <PrintLayout
      toolbar={
        <Button onClick={() => window.print()}>
          <PrinterIcon /> Print
        </Button>
      }
    >
      <div className="mx-auto max-w-3xl">
        {company ? <RentReceipt r={q.data} company={company} /> : null}
      </div>
    </PrintLayout>
  );
}
