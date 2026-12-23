"use client";

import { useOpsDb } from "@/data/api/ops-db";
import {
  ArrowLeftIcon,
  BellRingIcon,
  CameraIcon,
  ScaleIcon,
  UndoIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Panel } from "@/components/blocks/cards";
import {
  CoverageCard,
  MobileActionBar,
  ReceiptLineCard,
  UploadQueueList,
} from "@/components/blocks/mobile";
import { ResponsiveSheet } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { useSession } from "@/components/auth/session";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ReminderModal } from "@/components/sections/shared/reminder-modal";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { receiptsApi, useMutation, useQuery } from "@/data/api";
import type { Receipt, Requisition } from "@/domain";
import { useOnline } from "@/hooks/use-online";
import {
  sendQueuedReceipts,
  useReceiptQueue,
  useReceiptThumb,
} from "@/hooks/use-receipt-queue";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { formatTin } from "@/lib/receipt";
import { useReceiptFlow } from "./receipt-capture";
import { isFinanceRole, requisitionError } from "./requisition-parts";

type Data = Awaited<ReturnType<typeof receiptsApi.getReceipts>>;

/** S64 `/requisitions/[reqRef]/receipts`: coverage, one card per line, scan / upload, return cash, send to Finance. */
export function RequisitionReceiptsPage({ reqRef }: { reqRef: string }) {
  const q = useQuery(() => receiptsApi.getReceipts(reqRef), [reqRef]);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't open these receipts"
        description={requisitionError(q.error)}
        onRetry={q.retry}
        action={
          <Button asChild variant="outline">
            <Link href="/requisitions">Back to requisitions</Link>
          </Button>
        }
      />
    );
  if (!q.data) return <LinesSkeleton rows={6} />;
  const d = q.data;
  const r = d.requisition;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 md:gap-5">
      <header className="flex flex-col gap-1">
        <Link
          href={`/requisitions/${r.ref}`}
          className="-ml-1 inline-flex min-h-12 items-center gap-1 self-start px-1 text-sm text-ink-3 hover:text-ink md:min-h-8"
        >
          <ArrowLeftIcon className="size-4" aria-hidden /> {r.title}
        </Link>
        <h1 className="font-mono text-[24px] leading-tight font-semibold tabular-nums md:text-[28px]">
          {r.ref}
        </h1>
        <p className="text-sm text-ink-4">
          {d.paidAt
            ? `Paid ${formatRWF(d.paid, true)} on ${formatDate(d.paidAt, "short")} to ${r.payee.name}`
            : `Not paid yet · ${formatRWF(d.paid, true)}`}
        </p>
      </header>
      <ReceiptsBody d={d} />
    </div>
  );
}

/** The receipts work area (also embedded in S35 reconcile while the request is with the requester). */
export function ReceiptsBody({ d, embedded }: { d: Data; embedded?: boolean }) {
  const { user } = useSession();
  const router = useRouter();
  const online = useOnline();
  const r = d.requisition;
  const mine = user?.id === r.requesterId;
  const finance = isFinanceRole(user?.role);
  const queue = useReceiptQueue().filter((x) => x.reqRef === r.ref);
  const flow = useReceiptFlow(d);
  const send = useMutation(receiptsApi.sendReceiptsToFinance);
  const [ret, setRet] = useState(false);
  const [open, setOpen] = useState<Receipt>();
  const scan = (line: number) =>
    `/requisitions/${r.ref}/receipts/scan?line=${line}`;

  if (r.status !== "paid") {
    if (r.status === "receipts-submitted" || r.status === "reconciled")
      return (
        <div className="flex flex-col gap-4">
          <Callout tone={r.status === "reconciled" ? "success" : "info"}>
            {r.status === "reconciled"
              ? "Finance has checked these receipts and closed the request."
              : "These receipts are with Finance. They'll ask if anything is missing."}
          </Callout>
          <Lines d={d} onOpen={setOpen} />
          {!embedded && (finance || user?.role === "auditor") ? (
            <Button asChild variant="outline" className="self-start">
              <Link href={`/requisitions/${r.ref}/reconcile`}>
                <ScaleIcon /> Open reconciliation
              </Link>
            </Button>
          ) : null}
          <ReceiptSheet
            r={r}
            receipt={open}
            onClose={() => setOpen(undefined)}
          />
        </div>
      );
    return (
      <EmptyState
        title="Receipts are added after payment"
        description="You'll get a notification when Finance pays this request."
      />
    );
  }

  if (!mine && !finance)
    return (
      <EmptyState
        title="Only the requester adds receipts here"
        description="Finance checks them once they're sent."
      />
    );

  const total = d.lines.reduce((s, l) => s + l.receipts.length, 0);
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
      <div className="flex min-w-0 flex-col gap-3">
        {r.infoRequest ? (
          <Callout tone="warning">Finance: “{r.infoRequest.message}”</Callout>
        ) : null}
        <CoverageCard
          paid={d.paid}
          covered={d.covered}
          returned={d.returned}
          due={d.due ? formatDate(d.due, "short") : undefined}
        />
        {queue.length ? (
          <UploadQueueList
            items={queue.map((x) => ({
              id: x.id,
              label: `${d.lines[x.fields.line]?.name ?? "Receipt"} · ${formatRWF(x.fields.amount, true)}`,
              detail:
                x.state === "failed"
                  ? x.error
                  : online
                    ? undefined
                    : "Uploads when you're back online",
              state: x.state,
            }))}
            onRetry={online ? (id) => void sendQueuedReceipts(id) : undefined}
          />
        ) : null}
        <Lines
          d={d}
          queuedLines={queue.map((x) => x.fields.line)}
          onScan={mine ? (i) => router.push(scan(i)) : undefined}
          onOpen={setOpen}
        />
        <Callout tone="info">
          No EBM receipt? Finance can accept another proof, but VAT can&apos;t
          be claimed.
        </Callout>
        {!mine ? <ReceiptReminderButton r={r} className="self-start" /> : null}
      </div>

      {mine ? (
        <Panel
          title="Add a receipt"
          className="max-lg:hidden lg:sticky lg:top-20"
        >
          <div className="flex flex-col gap-3">
            <UploadDropzone
              multiple={false}
              accept="image/*,application/pdf"
              title="Drop a photo or PDF of the receipt"
              onFiles={(f) =>
                f[0] && void flow.start(f[0], "upload", f[0].name)
              }
              onReject={(_, why) => notify.error(why)}
            />
            <Button asChild variant="outline">
              <Link
                href={scan(d.lines.find((l) => !l.receipts.length)?.index ?? 0)}
              >
                <CameraIcon /> Use the camera
              </Link>
            </Button>
            <p className="text-xs text-ink-4">
              PEC reads the supplier, TIN, EBM number and total; you check them
              before saving.
            </p>
          </div>
        </Panel>
      ) : null}

      {mine ? (
        <MobileActionBar
          className="lg:col-span-2 max-md:-mx-4 md:rounded-card md:border"
          hint={
            !online
              ? "Connect to send"
              : d.coverage.canSend
                ? `${total} receipt${total === 1 ? "" : "s"}${d.returned ? ` + ${formatRWF(d.returned, true)} returned` : ""}`
                : d.hint
          }
        >
          <Button
            variant="outline"
            onClick={() => setRet(true)}
            disabled={d.coverage.canSend || !!r.cashReturnDeclared}
          >
            <UndoIcon />{" "}
            {r.cashReturnDeclared
              ? `${formatRWF(r.cashReturnDeclared.amount)} returned`
              : "Return unused money"}
          </Button>
          <Button
            disabled={!d.coverage.canSend || !online}
            loading={send.pending}
            onClick={async () => {
              try {
                const x = await send.run(r.ref);
                notify.success(
                  `Sent to Finance — ${x.to.split(" ")[0]} will check`,
                );
              } catch (e) {
                notify.error("Couldn't send to Finance.", {
                  description: errorText(e),
                });
              }
            }}
          >
            Send to Finance
          </Button>
        </MobileActionBar>
      ) : null}

      {flow.sheet}
      {ret ? (
        <ReturnCashSheet
          r={r}
          remaining={d.coverage.remaining}
          onClose={() => setRet(false)}
        />
      ) : null}
      <ReceiptSheet
        r={r}
        receipt={open}
        onClose={() => setOpen(undefined)}
        canRemove={mine}
      />
    </div>
  );
}

function Lines({
  d,
  queuedLines = [],
  onScan,
  onOpen,
}: {
  d: Data;
  queuedLines?: number[];
  onScan?: (line: number) => void;
  onOpen: (r: Receipt) => void;
}) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Lines">
      {d.lines.map((l) => (
        <li key={l.index} className="flex flex-col gap-2">
          {l.receipts.length ? (
            l.receipts.map((rc) => (
              <CoveredLine
                key={rc.id}
                name={
                  l.receipts.length > 1
                    ? `${l.name} (${formatRWF(rc.amount)})`
                    : l.name
                }
                amount={l.amount}
                receipt={rc}
                onOpen={() => onOpen(rc)}
              />
            ))
          ) : (
            <ReceiptLineCard
              name={l.name}
              amount={l.amount}
              state={queuedLines.includes(l.index) ? "queued" : "needs"}
              onScan={onScan && (() => onScan(l.index))}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function CoveredLine({
  name,
  amount,
  receipt,
  onOpen,
}: {
  name: string;
  amount: number;
  receipt: Receipt;
  onOpen: () => void;
}) {
  const thumb = useReceiptThumb(receipt);
  return (
    <ReceiptLineCard
      name={name}
      amount={amount}
      state="covered"
      proof={receipt.ebmNumber ? "Receipt EBM" : "Other proof"}
      thumbSrc={thumb}
      onOpen={onOpen}
    />
  );
}

/** One saved receipt: photo + fields; the requester can remove it while it's still with them. */
function ReceiptSheet({
  r,
  receipt,
  onClose,
  canRemove,
}: {
  r: Requisition;
  receipt?: Receipt;
  onClose: () => void;
  canRemove?: boolean;
}) {
  const thumb = useReceiptThumb(receipt);
  const remove = useMutation(receiptsApi.removeReceipt);
  if (!receipt) return null;
  const rows: [string, string][] = [
    ["Supplier", receipt.vendor],
    ...(receipt.tin
      ? [["TIN", formatTin(receipt.tin)] as [string, string]]
      : []),
    ["EBM number", receipt.ebmNumber ?? "None (other proof)"],
    ["Date", formatDate(receipt.date, "medium")],
    ["Total", formatRWF(receipt.amount, true)],
    ...(receipt.vat
      ? [["VAT (18% incl.)", formatRWF(receipt.vat, true)] as [string, string]]
      : []),
  ];
  return (
    <ResponsiveSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={r.items[receipt.line ?? 0]?.description ?? "Receipt"}
      description={
        receipt.source === "scan"
          ? "Scanned on phone"
          : receipt.source === "upload"
            ? "Uploaded"
            : undefined
      }
      footer={
        canRemove && r.status === "paid" ? (
          <Button
            variant="outline"
            loading={remove.pending}
            onClick={async () => {
              try {
                await remove.run(r.ref, receipt.id);
                notify.success("Receipt removed");
                onClose();
              } catch (e) {
                notify.error("Couldn't remove the receipt.", {
                  description: errorText(e),
                });
              }
            }}
          >
            Remove and rescan
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- object URL
          <img
            src={thumb}
            alt={`Receipt from ${receipt.vendor}`}
            className="max-h-72 self-center rounded-[10px] border border-line object-contain sm:w-40"
          />
        ) : null}
        <dl className="flex-1 divide-y divide-line rounded-card border border-line text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 px-3 py-2.5">
              <dt className="text-ink-4">{k}</dt>
              <dd className="text-right font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </ResponsiveSheet>
  );
}

/** "Return unused money": the requester sends cash back by MoMo / deposit and gives the reference. */
function ReturnCashSheet({
  r,
  remaining,
  onClose,
}: {
  r: Requisition;
  remaining: number;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState<number | null>(remaining);
  const [ref, setRef] = useState("");
  const [tried, setTried] = useState(false);
  const m = useMutation(receiptsApi.declareCashReturn);
  const amountErr =
    !amount || amount <= 0
      ? "Enter the amount you sent back"
      : amount > remaining
        ? `Only ${formatRWF(remaining, true)} is left to cover`
        : undefined;
  const refErr =
    ref.trim().length < 4 ? "Enter the MoMo or deposit reference" : undefined;
  return (
    <ResponsiveSheet
      open
      onOpenChange={(o) => !o && !m.pending && onClose()}
      title="Return unused money"
      description={`Send it to Finance by MoMo or bank deposit, then add the reference. Finance confirms it when they check ${r.ref}.`}
      footer={
        <>
          <Button
            loading={m.pending}
            onClick={async () => {
              setTried(true);
              if (amountErr || refErr) return;
              try {
                await m.run(r.ref, { amount: amount!, reference: ref });
                notify.success(
                  `Return of ${formatRWF(amount!, true)} noted — Finance will confirm`,
                );
                onClose();
              } catch (e) {
                notify.error("Couldn't save the return.", {
                  description: errorText(e),
                });
              }
            }}
          >
            Save return
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Amount returned"
          htmlFor="ret-amount"
          required
          error={tried ? amountErr : undefined}
        >
          <MoneyField
            id="ret-amount"
            value={amount}
            onChange={setAmount}
            max={remaining}
          />
        </FormField>
        <FormField
          label="MoMo or deposit reference"
          htmlFor="ret-ref"
          required
          error={tried ? refErr : undefined}
        >
          <Input
            id="ret-ref"
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="e.g. MP261222.1430.A12345"
            autoComplete="off"
          />
        </FormField>
      </div>
    </ResponsiveSheet>
  );
}

/** Finance → requester "please upload the receipts" (one dialog, shared with events bills). */
export function ReceiptReminderButton({
  r,
  className,
}: {
  r: Requisition;
  className?: string;
}) {
  const db = useOpsDb("requisition");
  const [open, setOpen] = useState(false);
  const requester = db.users.find((u) => u.id === r.requesterId);
  return (
    <>
      <Button
        variant="outline"
        className={className}
        onClick={() => setOpen(true)}
      >
        <BellRingIcon /> Send reminder
      </Button>
      {open ? (
        <ReminderModal
          toName={requester?.name ?? "the requester"}
          defaultMessage={`Please upload the receipts for ${r.ref} (${r.title}).`}
          onSend={(msg) => receiptsApi.sendReceiptReminder(r.ref, msg)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** ReceiptsBody with its own query (embedded in S35 reconcile). */
export function ReceiptsWork({ reqRef }: { reqRef: string }) {
  const q = useQuery(() => receiptsApi.getReceipts(reqRef), [reqRef]);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load the receipts"
        description={requisitionError(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={4} />;
  return <ReceiptsBody d={q.data} embedded />;
}
