"use client";

import { stageFile } from "@/data/remote/upload";
import { format } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import {
  BanknoteIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  LandmarkIcon,
  MessageSquareIcon,
  SmartphoneIcon,
  TimerOffIcon,
  XCircleIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/chip";
import { DatePicker } from "@/components/ui/date-picker";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { AccountPicker } from "@/components/sections/shared/account-picker";
import { at, today } from "@/data/clock";
import type { PaymentMethod } from "@/domain/common";
import { allocate, type Allocatable, type Allocation } from "@/lib/allocation";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { normalizeRwPhone } from "@/lib/momo";
import { momoStatus, type MomoResult } from "@/data/remote/momo";
import { cn } from "@/lib/utils";
import { LinesSkeleton } from "../scaffold/overview-page";

/**
 * How a payment would settle what's owed: oldest first, applied / remaining per item,
 * credit left over. Used with RecordPaymentForm (S13 S14 S18 S32 S41).
 */
export function AllocationPreview({
  allocation,
  loading,
}: {
  allocation: Allocation | undefined;
  loading?: boolean;
}) {
  if (loading || !allocation) return <LinesSkeleton rows={2} />;
  if (allocation.lines.length === 0)
    return (
      <p className="text-sm text-ink-4">
        Nothing is owed. The whole amount will be kept as credit.
      </p>
    );
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <ul className="divide-y divide-divider rounded-[12px] border border-line">
        {allocation.lines.map((l) => (
          <li
            key={l.id}
            className="flex items-center gap-3 px-3 py-2.5 text-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-ink">{l.label}</div>
              <div className="text-xs text-ink-4">
                Owed {formatRWF(l.balance)} · due {formatDate(at(l.dueDate))}
              </div>
            </div>
            <Money
              amount={l.applied}
              className={cn("font-medium", l.applied === 0 && "text-ink-4")}
            />
            <Chip
              tone={
                l.remaining === 0
                  ? "success"
                  : l.applied > 0
                    ? "warning"
                    : "neutral"
              }
              className="w-24 justify-center"
            >
              {l.remaining === 0
                ? "Paid in full"
                : l.applied > 0
                  ? "Part paid"
                  : "Unpaid"}
            </Chip>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-between gap-2 text-[13px]">
        <span className="text-ink-3">
          Still owed after this:{" "}
          <strong className="text-ink tabular-nums">
            {formatRWF(allocation.outstanding, true)}
          </strong>
        </span>
        {allocation.credit > 0 ? (
          <span className="text-info">
            <strong className="tabular-nums">
              {formatRWF(allocation.credit, true)}
            </strong>{" "}
            kept as credit
          </span>
        ) : null}
      </div>
    </div>
  );
}

export type CollectedPayment = {
  method: PaymentMethod;
  reference: string;
  phone?: string;
  tendered?: number;
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  momo: "MTN MoMo",
  airtel: "Airtel Money",
  cash: "Cash",
  bank: "Bank transfer",
  card: "Card",
};
const METHOD_ICON: Record<PaymentMethod, ReactNode> = {
  momo: <SmartphoneIcon />,
  airtel: <SmartphoneIcon />,
  cash: <BanknoteIcon />,
  bank: <LandmarkIcon />,
  card: <CreditCardIcon />,
};

/** Mobile money prompt lifecycle. */
export type PushState = "idle" | "waiting" | "paid" | "declined" | "timeout";

/**
 * Collects the money for one amount: MoMo / Airtel (a server push where `requestPush` is given,
 * else the transaction ID), cash with change, bank reference or card terminal slip. Calls `onCollected` once the money is in.
 * Used by S13 S23 S27 S28 S33 and RecordPaymentForm.
 */
export function PaymentCollector({
  amount,
  methods = ["momo", "airtel", "cash", "bank", "card"],
  method: controlled,
  onMethodChange,
  onCollected,
  busy,
  defaultPhone = "",
  requestPush,
}: {
  amount: number;
  methods?: PaymentMethod[];
  method?: PaymentMethod;
  onMethodChange?: (m: PaymentMethod) => void;
  onCollected: (p: CollectedPayment) => void;
  busy?: boolean;
  defaultPhone?: string;
  /** Where the server can send a mobile money prompt; without it the transaction ID is typed in. */
  requestPush?: (p: { phone: string; amount: number; method: "momo" | "airtel" }) => Promise<MomoResult>;
}) {
  const id = useId();
  const [local, setLocal] = useState<PaymentMethod>(methods[0]!);
  const method = controlled ?? local;
  const setMethod = (m: PaymentMethod) =>
    onMethodChange ? onMethodChange(m) : setLocal(m);
  const [phone, setPhone] = useState(defaultPhone);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [push, setPush] = useState<PushState>("idle");
  const [tendered, setTendered] = useState<number | null>(null);
  const [reference, setReference] = useState("");
  // Bumped on cancel or unmount so a late poll is ignored.
  const attempt = useRef(0);
  useEffect(() => () => void attempt.current++, []);

  const normalized = normalizeRwPhone(phone);
  const mobile = method === "momo" || method === "airtel";
  const phoneError =
    phoneTouched && !normalized
      ? "Enter a Rwandan mobile number, e.g. 0788 123 456"
      : undefined;

  const sendPush = async () => {
    setPhoneTouched(true);
    if (!requestPush || !normalized || amount <= 0 || (method !== "momo" && method !== "airtel")) return;
    const mine = ++attempt.current;
    setPush("waiting");
    try {
      let r = await requestPush({ phone: normalized, amount, method });
      // shortcut: polls for 60 s; use the server's event stream if providers get slower.
      for (let i = 0; r.status === "pending" && i < 30 && mine === attempt.current; i++) {
        await new Promise((done) => setTimeout(done, 2000));
        r = await momoStatus(method, r.providerRef);
      }
      if (mine !== attempt.current) return;
      setPush(r.status === "success" ? "paid" : r.status === "failed" ? "declined" : "timeout");
      if (r.status === "success") onCollected({ method, phone: normalized, reference: r.providerRef });
    } catch (e) {
      if (mine !== attempt.current) return;
      setPush("idle");
      notify.error("Couldn't send the request.", { description: errorText(e) });
    }
  };
  const cancelPush = () => {
    attempt.current++;
    setPush("idle");
  };

  const change = tendered !== null ? tendered - amount : 0;
  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label="Payment method"
        className="flex flex-wrap gap-2"
      >
        {methods.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={m === method}
            disabled={push === "waiting"}
            onClick={() => {
              setMethod(m);
              cancelPush();
            }}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-control border px-3 text-sm font-medium transition-colors disabled:opacity-50 [&_svg]:size-4",
              m === method
                ? "border-brand bg-brand-tint text-brand-ink ring-3 ring-brand-ring"
                : "border-line bg-surface text-ink-2 hover:border-line-strong",
            )}
          >
            {METHOD_ICON[m]}
            {METHOD_LABEL[m]}
          </button>
        ))}
      </div>

      {mobile && requestPush ? (
        <AnimatePresence mode="wait" initial={false}>
          {push === "idle" ? (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <FormField
                label={`${METHOD_LABEL[method]} number`}
                htmlFor={`${id}-phone`}
                error={phoneError}
                className="flex-1"
              >
                <Input
                  id={`${id}-phone`}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0788 123 456"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => setPhoneTouched(true)}
                  aria-invalid={Boolean(phoneError)}
                />
              </FormField>
              <Button onClick={() => void sendPush()} disabled={amount <= 0 || busy}>
                Send request for {formatRWF(amount, true)}
              </Button>
            </motion.div>
          ) : (
            <motion.div
              key={push}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="status"
              aria-live="polite"
              className={cn(
                "flex items-start gap-3 rounded-[14px] border p-4",
                push === "paid"
                  ? "border-success/30 bg-success-tint"
                  : push === "waiting"
                    ? "border-line bg-subtle"
                    : "border-danger/30 bg-danger-soft",
              )}
            >
              {push === "waiting" ? (
                <Spinner className="mt-0.5 size-5 text-brand-ink" />
              ) : push === "paid" ? (
                <CheckCircle2Icon className="size-5 text-success" />
              ) : push === "declined" ? (
                <XCircleIcon className="size-5 text-danger" />
              ) : (
                <TimerOffIcon className="size-5 text-danger" />
              )}
              <div className="min-w-0 flex-1 text-sm">
                {push === "waiting" ? (
                  <>
                    <div className="font-semibold text-ink">
                      Waiting for {normalized} to approve
                    </div>
                    <div className="text-ink-3">
                      Ask the payer to enter their PIN on their phone.
                    </div>
                  </>
                ) : push === "paid" ? (
                  <div className="font-semibold text-success">
                    {formatRWF(amount, true)} received from {normalized}
                  </div>
                ) : push === "declined" ? (
                  <>
                    <div className="font-semibold text-danger">
                      The payer declined the request
                    </div>
                    <div className="text-ink-3">
                      Check the number with them, then send it again or take
                      cash.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-semibold text-danger">
                      No answer from {normalized}
                    </div>
                    <div className="text-ink-3">
                      The request timed out. Send it again or record the payment
                      as cash.
                    </div>
                  </>
                )}
              </div>
              {push === "waiting" ? (
                <Button variant="ghost" size="sm" onClick={cancelPush}>
                  Cancel
                </Button>
              ) : push !== "paid" ? (
                <div className="flex flex-col gap-1.5 sm:flex-row">
                  <Button variant="outline" size="sm" onClick={() => void sendPush()}>
                    Send again
                  </Button>
                  {methods.includes("cash") ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        cancelPush();
                        setMethod("cash");
                      }}
                    >
                      Take cash
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      ) : method === "cash" ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <FormField
            label="Cash received"
            htmlFor={`${id}-cash`}
            className="flex-1"
            error={
              tendered !== null && change < 0
                ? `That's ${formatRWF(-change, true)} short of ${formatRWF(amount, true)}`
                : undefined
            }
          >
            <MoneyField
              id={`${id}-cash`}
              value={tendered}
              onChange={setTendered}
              quickAmounts={[
                amount,
                Math.ceil(amount / 5000) * 5000,
                Math.ceil(amount / 10000) * 10000,
              ].filter((v, i, a) => a.indexOf(v) === i)}
            />
          </FormField>
          <div className="pb-2 text-sm text-ink-3">
            Change:{" "}
            <strong className="text-ink tabular-nums">
              {formatRWF(Math.max(0, change), true)}
            </strong>
          </div>
          <Button
            disabled={tendered === null || change < 0 || busy}
            loading={busy}
            onClick={() =>
              onCollected({
                method,
                tendered: tendered ?? amount,
                reference: "CASH",
              })
            }
          >
            Record cash
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <FormField
            label={mobile ? `${METHOD_LABEL[method]} transaction ID` : method === "bank" ? "Bank reference" : "Card slip number"}
            htmlFor={`${id}-ref`}
            className="flex-1"
            helper={
              mobile
                ? "From the confirmation SMS, once the money has arrived"
                : method === "bank"
                ? "From the bank statement or transfer slip"
                : "Last digits printed on the terminal slip"
            }
          >
            <Input
              id={`${id}-ref`}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={mobile ? "Transaction ID" : method === "bank" ? "FT26355XXXX" : "000123"}
            />
          </FormField>
          <Button
            disabled={!reference.trim() || amount <= 0 || busy}
            loading={busy}
            onClick={() => onCollected({ method, reference: reference.trim() })}
          >
            Record {mobile ? "payment" : method === "bank" ? "transfer" : "card payment"}
          </Button>
        </div>
      )}
    </div>
  );
}

export type RecordedPayment = CollectedPayment & {
  amount: number;
  date: string;
  allocation: Allocation;
  accountId?: string;
};

/**
 * Record a payment against what a party owes: amount (default = everything owed), date,
 * method via PaymentCollector, live AllocationPreview. `onSubmit` persists it and may throw.
 * Used by S13 S14 S18 S32 S41.
 */
export function RecordPaymentForm({
  payer,
  items,
  defaultAmount,
  allowCredit = true,
  methods,
  onSubmit,
  loading,
  defaultPhone,
  autoAccount,
  requestPush,
}: {
  requestPush?: Parameters<typeof PaymentCollector>[0]["requestPush"];
  /** Show the company account picker (api mode). */
  autoAccount?: boolean;
  /** Prefills the MoMo / Airtel number (the payer's phone). */
  defaultPhone?: string;
  payer: string;
  items: Allocatable[] | undefined;
  defaultAmount?: number;
  /** False: amounts above what's owed are an error instead of credit. */
  allowCredit?: boolean;
  methods?: PaymentMethod[];
  onSubmit: (p: RecordedPayment) => Promise<unknown>;
  loading?: boolean;
}) {
  const id = useId();
  const owed = (items ?? []).reduce((s, i) => s + Math.max(0, i.balance), 0);
  const [amount, setAmount] = useState<number | null>(
    defaultAmount ?? (owed || null),
  );
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>(methods?.[0] ?? "momo");
  const [accountId, setAccountId] = useState<string>();
  const value = amount ?? 0;
  const allocation = useMemo(
    () => (items ? allocate(value, items) : undefined),
    [items, value],
  );
  const error =
    value <= 0
      ? undefined
      : !allowCredit && value > owed
        ? `Amount can't be more than the ${formatRWF(owed, true)} owed`
        : undefined;

  const submit = async (p: CollectedPayment) => {
    if (!allocation || value <= 0 || error) return;
    setBusy(true);
    try {
      await onSubmit({ ...p, amount: value, date, allocation, accountId });
    } catch (e) {
      notify.error("Couldn't record payment.", {
        description: errorText(e),
        retry: () => void submit(p),
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LinesSkeleton rows={4} />;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
        <FormField
          label={`Amount from ${payer}`}
          htmlFor={`${id}-amt`}
          error={error}
          helper={owed ? `${formatRWF(owed, true)} owed in total` : undefined}
        >
          <MoneyField
            id={`${id}-amt`}
            value={amount}
            onChange={setAmount}
            max={owed || undefined}
            aria-invalid={Boolean(error)}
          />
        </FormField>
        <FormField label="Payment date" htmlFor={`${id}-date`}>
          <DatePicker
            id={`${id}-date`}
            value={new Date(at(date, "12:00"))}
            onChange={(d) => d && setDate(format(d, "yyyy-MM-dd"))}
          />
        </FormField>
      </div>
      <section
        aria-label="How this payment is applied"
        className="flex flex-col gap-2"
      >
        <h3 className="text-sm font-semibold">How it&apos;s applied</h3>
        <AllocationPreview allocation={allocation} />
      </section>
      {allowCredit && allocation && allocation.credit > 0 ? (
        <Callout tone="info">
          {formatRWF(allocation.credit, true)} is more than what&apos;s owed and
          will be kept as credit for {payer}.
        </Callout>
      ) : null}
      <section aria-label="Collect payment" className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Payment method</h3>
        <PaymentCollector
          requestPush={requestPush}
          amount={error ? 0 : value}
          methods={methods}
          method={method}
          onMethodChange={(m) => {
            setMethod(m);
            setAccountId(undefined);
          }}
          onCollected={submit}
          busy={busy}
          defaultPhone={defaultPhone}
        />
        {autoAccount ? <AccountPicker method={method} value={accountId} onChange={setAccountId} /> : null}
      </section>
    </div>
  );
}

/** What LedgerPaymentModal collects; fields a caller didn't ask for stay undefined. */
export type LedgerPayment = {
  amount: number;
  accountId?: string;
  method?: PaymentMethod;
  date?: string;
  reference?: string;
  note?: string;
  proof?: string;
};
const LEDGER_METHODS: PaymentMethod[] = ["bank", "momo", "airtel", "cash", "card"];

/**
 * The one "record a payment against the books" modal (pay a bill/tax/landlord, receive on an
 * invoice or a sale): fixed or editable amount, then only the fields the caller turns on —
 * account, method, date, reference, note, proof. Sibling of RecordPaymentForm, which handles
 * collection with allocation (rent, tenants). Validation is local; API errors show inline.
 */
export function LedgerPaymentModal({
  open,
  onOpenChange,
  title,
  description,
  submitLabel = "Record payment",
  amount: fixed,
  maxAmount,
  defaultAmount,
  amountHelper,
  account,
  defaultAccountId,
  accountLabel = "Paid from",
  method,
  autoAccount,
  defaultMethod = "bank",
  date,
  reference,
  note,
  proof,
  children,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: ReactNode;
  submitLabel?: string;
  /** Fixed amount (not editable). Omit to let the user enter up to `maxAmount`. */
  amount?: number;
  maxAmount?: number;
  defaultAmount?: number;
  amountHelper?: string;
  /** Accounts to choose from; omit to hide the field. */
  account?: { value: string; label: string }[];
  defaultAccountId?: string;
  accountLabel?: string;
  method?: boolean;
  /** Method-filtered company account with an "Auto" default (api mode); instead of `account`. */
  autoAccount?: boolean;
  defaultMethod?: PaymentMethod;
  /** Payment date (defaults to today, can't be in the future). */
  date?: boolean;
  reference?: { required?: boolean; placeholder?: string; minLength?: number };
  note?: { label: string; placeholder?: string; required?: boolean };
  proof?: { label?: string; required?: boolean };
  children?: ReactNode;
  onSubmit: (p: LedgerPayment) => Promise<unknown> | unknown;
}) {
  const id = useId();
  const [amt, setAmt] = useState<number | null>(defaultAmount ?? null);
  const [accountId, setAccountId] = useState(
    defaultAccountId ?? account?.[0]?.value ?? "",
  );
  const [m, setM] = useState<PaymentMethod>(defaultMethod);
  const [day, setDay] = useState(today());
  const [picked, setPicked] = useState<string>();
  const [ref, setRef] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState<string>();
  const value = fixed ?? amt ?? 0;
  const errors = {
    amount:
      fixed !== undefined
        ? undefined
        : !value || value < 1
          ? "Enter an amount above 0."
          : maxAmount !== undefined && value > maxAmount
            ? `Amount can't be more than ${formatRWF(maxAmount, true)}.`
            : undefined,
    account: account && !accountId ? "Choose the account." : undefined,
    date: date && day > today() ? "Payment date can't be in the future." : undefined,
    reference:
      reference?.required && ref.trim().length < (reference.minLength ?? 1)
        ? "Enter the bank or MoMo transaction reference."
        : undefined,
    note: note?.required && !text.trim() ? `Add the ${note.label.toLowerCase()}.` : undefined,
    proof: proof?.required && !file ? "Attach the payment receipt." : undefined,
  };
  const show = (k: keyof typeof errors) => (touched ? errors[k] : undefined);
  const submit = async () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    setApiError(undefined);
    try {
      await onSubmit({
        amount: value,
        ...(account && { accountId }),
        ...(autoAccount && { accountId: picked }),
        ...(method && { method: m }),
        ...(date && { date: day }),
        ...(reference && { reference: ref.trim() }),
        ...(note && { note: text.trim() }),
        ...(proof && { proof: file }),
      });
    } catch (e) {
      setApiError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Saving…" : submitLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {fixed === undefined ? (
          <FormField
            label="Amount"
            htmlFor={`${id}-amt`}
            required
            error={show("amount")}
            helper={
              amountHelper ??
              (maxAmount !== undefined ? `Up to ${formatRWF(maxAmount, true)}` : undefined)
            }
          >
            <MoneyField
              id={`${id}-amt`}
              value={amt}
              onChange={setAmt}
              max={maxAmount}
              quickAmounts={maxAmount ? [maxAmount] : undefined}
              aria-invalid={Boolean(show("amount"))}
            />
          </FormField>
        ) : null}
        {account ? (
          <FormField label={accountLabel} htmlFor={`${id}-acc`} required error={show("account")}>
            <SimpleSelect
              id={`${id}-acc`}
              value={accountId}
              onChange={setAccountId}
              options={account}
              placeholder="Choose an account"
              invalid={Boolean(show("account"))}
            />
          </FormField>
        ) : null}
        {method || date ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {method ? (
              <FormField label="Method" htmlFor={`${id}-method`}>
                <SimpleSelect
                  id={`${id}-method`}
                  value={m}
                  onChange={(v) => {
                    setM(v);
                    setPicked(undefined);
                  }}
                  options={LEDGER_METHODS.map((x) => ({ value: x, label: METHOD_LABEL[x] }))}
                />
              </FormField>
            ) : null}
            {date ? (
              <FormField label="Payment date" htmlFor={`${id}-date`} error={show("date")}>
                <DatePicker
                  id={`${id}-date`}
                  value={new Date(at(day, "12:00"))}
                  onChange={(d) => d && setDay(format(d, "yyyy-MM-dd"))}
                />
              </FormField>
            ) : null}
          </div>
        ) : null}
        {autoAccount ? <AccountPicker method={m} value={picked} onChange={setPicked} /> : null}
        {reference ? (
          <FormField
            label="Reference"
            htmlFor={`${id}-ref`}
            required={reference.required}
            error={show("reference")}
          >
            <Input
              id={`${id}-ref`}
              value={ref}
              onChange={(e) => setRef(e.target.value)}
              placeholder={reference.placeholder ?? "Bank transfer or receipt number"}
            />
          </FormField>
        ) : null}
        {note ? (
          <FormField label={note.label} htmlFor={`${id}-note`} required={note.required} error={show("note")}>
            <Textarea
              id={`${id}-note`}
              value={text}
              maxLength={200}
              onChange={(e) => setText(e.target.value)}
              placeholder={note.placeholder}
            />
          </FormField>
        ) : null}
        {proof ? (
          <FormField
            label={proof.label ?? "Payment receipt"}
            required={proof.required}
            error={show("proof")}
            helper={file || undefined}
          >
            <UploadDropzone
              compact
              multiple={false}
              accept="application/pdf,image/*"
              maxSize={20 * 1024 * 1024}
              hint="PDF or photo, up to 20 MB"
              onFiles={(fs) => fs[0] && setFile(stageFile(fs[0]))}
              onReject={() => notify.error("Upload failed — file larger than 20 MB")}
            />
          </FormField>
        ) : null}
        {children}
        {apiError ? <Callout tone="danger">{apiError}</Callout> : null}
      </div>
    </Modal>
  );
}

export type ReminderRecipient = {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  amount: number;
  daysLate: number;
};
type Channel = "sms" | "email";

/** Fills {name}, {amount}, {days} in a reminder template. */
export const fillTemplate = (tpl: string, r: ReminderRecipient) =>
  tpl
    .replaceAll("{name}", r.name.split(" ")[0] ?? r.name)
    .replaceAll("{amount}", formatRWF(r.amount, true))
    .replaceAll("{days}", String(r.daysLate));

/**
 * Pick who to remind, the channel and the message (with a live preview), then send.
 * Recipients missing the channel's contact are shown but can't be picked.
 * Used by S08 S11 S13 S14.
 */
export function SendRemindersModal({
  open,
  onOpenChange,
  recipients,
  onSend,
  defaultMessage = "Hello {name}, your rent of {amount} is {days} days late. Please pay by MoMo to 0788 000 111 or at the office. Thank you, PEC Properties.",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  recipients: ReminderRecipient[];
  onSend: (
    ids: string[],
    channel: Channel,
    message: string,
  ) => Promise<unknown>;
  defaultMessage?: string;
}) {
  const id = useId();
  const [channel, setChannel] = useState<Channel>("sms");
  const reachable = (r: ReminderRecipient) =>
    Boolean(channel === "sms" ? r.phone : r.email);
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(recipients.map((r) => r.id)),
  );
  const [message, setMessage] = useState(defaultMessage);
  const [sending, setSending] = useState(false);
  const chosen = recipients.filter((r) => picked.has(r.id) && reachable(r));
  const allOn =
    chosen.length === recipients.filter(reachable).length && chosen.length > 0;
  const preview = chosen[0] ?? recipients[0];

  const send = async () => {
    const n = chosen.length;
    setSending(true);
    try {
      await notify.promise(
        onSend(
          chosen.map((r) => r.id),
          channel,
          message,
        ),
        {
          loading: `Sending ${n} reminder${n === 1 ? "" : "s"}…`,
          success: `${n} reminder${n === 1 ? "" : "s"} sent by ${channel === "sms" ? "SMS" : "email"}`,
          error: (e) => `Couldn't send reminders. ${errorText(e)}`,
        },
      );
      onOpenChange(false);
    } catch {
      /* toast already shows the error; keep the modal open to retry */
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Send payment reminders"
      description="Tenants get one message each. You can change the wording first."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={send}
            loading={sending}
            disabled={chosen.length === 0 || !message.trim()}
          >
            <MessageSquareIcon /> Send {chosen.length} reminder
            {chosen.length === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl
          aria-label="Channel"
          value={channel}
          onChange={setChannel}
          segments={[
            { value: "sms", label: "SMS" },
            { value: "email", label: "Email" },
          ]}
        />
        <div className="rounded-[12px] border border-line">
          <label className="flex items-center gap-3 border-b border-line bg-sunken px-3 py-2 text-[13px] font-medium text-ink-3">
            <Checkbox
              checked={allOn ? true : chosen.length ? "indeterminate" : false}
              onCheckedChange={(v) =>
                setPicked(
                  new Set(
                    v ? recipients.filter(reachable).map((r) => r.id) : [],
                  ),
                )
              }
              aria-label="Select everyone"
            />
            {chosen.length} of {recipients.length} selected
          </label>
          <ul className="max-h-56 divide-y divide-divider overflow-y-auto">
            {recipients.map((r) => {
              const ok = reachable(r);
              return (
                <li key={r.id}>
                  <label
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 text-sm",
                      !ok && "text-ink-4",
                    )}
                  >
                    <Checkbox
                      checked={ok && picked.has(r.id)}
                      disabled={!ok}
                      onCheckedChange={(v) =>
                        setPicked((s) => {
                          const n = new Set(s);
                          if (v) n.add(r.id);
                          else n.delete(r.id);
                          return n;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {r.name}
                      </span>
                      <span className="block text-xs text-ink-4">
                        {ok
                          ? channel === "sms"
                            ? r.phone
                            : r.email
                          : `No ${channel === "sms" ? "phone number" : "email"} on file`}
                      </span>
                    </span>
                    <span className="text-right">
                      <Money
                        amount={r.amount}
                        className="block text-sm font-medium"
                      />
                      <span className="text-xs text-danger">
                        {r.daysLate} days late
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
        <FormField
          label="Message"
          htmlFor={`${id}-msg`}
          helper="{name}, {amount} and {days} are filled in for each tenant."
          error={!message.trim() ? "Write a message to send" : undefined}
        >
          <Textarea
            id={`${id}-msg`}
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </FormField>
        {preview ? (
          <div className="rounded-[12px] bg-subtle p-3 text-[13px] text-ink-2">
            <div className="mb-1 text-xs font-medium text-ink-4">
              Preview for {preview.name}
            </div>
            {fillTemplate(message, preview)}
            {channel === "sms" ? (
              <div className="mt-1 text-[11px] text-ink-4">
                {fillTemplate(message, preview).length} characters ·{" "}
                {Math.ceil(fillTemplate(message, preview).length / 160)} SMS
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
