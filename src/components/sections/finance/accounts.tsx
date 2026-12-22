"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ArrowLeftRightIcon,
  ArrowRightIcon,
  ArrowUpDownIcon,
  InfoIcon,
  PlusIcon,
  ScaleIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { PageHeader } from "@/components/blocks/entity-header";
import { Button } from "@/components/ui/button";
import { DepartmentChip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { financeApi, useDb, useQuery } from "@/data/api";
import type { NewAccount } from "@/data/api/finance";
import { periodOf, today } from "@/data/clock";
import { accountBalance } from "@/data/selectors/finance";
import {
  ledgerName,
  transferFee,
  txStatus,
} from "@/data/selectors/finance-views";
import type { Account, Transaction } from "@/domain/finance";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF, formatSignedRWF } from "@/lib/format";
import { parseAsBoolean, parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { AccountCard, AccountIcon, SimpleSelect, TxStatusChip } from "./parts";

const SPEC = {
  account: { ...parseAsString, default: "" },
  transfer: { ...parseAsBoolean, default: false, history: "push" as const },
  from: { ...parseAsString, default: "" },
  add: { ...parseAsBoolean, default: false, history: "push" as const },
};
const col = createColumnHelper<typeof dataTableFeatures, Transaction>();

/** S42 accounts: balances per bank/MoMo/cash account, recent activity, transfer modal (?transfer=1). */
export function AccountsPage() {
  const db = useDb();
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const res = useQuery(() => financeApi.getAccounts(), []);
  const canMove = useCan("accounts", "edit");
  const d = res.data;
  const selected =
    d?.rows.find((r) => r.account.slug === q.account) ?? d?.rows[0];
  const recent = useMemo(
    () =>
      selected
        ? db.transactions
            .filter(
              (t) => t.accountId === selected.account.id && t.status !== "void",
            )
            .sort(
              (a, b) =>
                b.date.localeCompare(a.date) || b.ref.localeCompare(a.ref),
            )
            .slice(0, 12)
        : [],
    [db.transactions, selected],
  );
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor("date", {
          header: "Date",
          cell: (c) => (
            <span className="whitespace-nowrap text-ink-3">
              {formatDate(c.getValue(), "short")}
            </span>
          ),
        }),
        col.accessor("description", {
          header: "Description",
          cell: (c) => (
            <span className="block min-w-44">
              <span className="block font-medium">{c.getValue()}</span>
              <span className="block text-xs text-ink-4">
                {c.row.original.counterparty}
              </span>
            </span>
          ),
        }),
        col.accessor("departmentId", {
          header: "Department",
          cell: (c) =>
            c.row.original.ledgerCode ? (
              <DepartmentChip department={c.getValue()} />
            ) : (
              "—"
            ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor("ledgerCode", {
          header: "Category",
          cell: (c) => ledgerName(db, c.getValue()),
          meta: { hideBelow: "xl" },
        }),
        col.display({
          id: "amount",
          header: "Amount",
          cell: (c) => (
            <span
              className={cn(
                "font-semibold tabular-nums",
                c.row.original.direction === "in" && "text-success",
              )}
            >
              {formatSignedRWF(
                c.row.original.direction === "in"
                  ? c.row.original.amount
                  : -c.row.original.amount,
              )}
            </span>
          ),
          meta: { numeric: true },
        }),
        col.display({
          id: "status",
          header: "Status",
          cell: (c) => <TxStatusChip status={txStatus(c.row.original)} />,
          meta: { hideBelow: "md" },
        }),
      ]),
    [db],
  );
  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <PageHeader
        title="Accounts"
        description={
          d
            ? `Total cash ${formatRWF(d.total, true)} · ${d.rows.length} accounts`
            : "Bank, mobile money and cash balances"
        }
        actions={
          canMove ? (
            <>
              <Button
                variant="outline"
                onClick={() => setQ({ add: true }, "push")}
              >
                <PlusIcon /> Add account
              </Button>
              <Button
                onClick={() =>
                  setQ(
                    { transfer: true, from: selected?.account.slug ?? null },
                    "push",
                  )
                }
              >
                <ArrowLeftRightIcon /> Transfer
              </Button>
            </>
          ) : undefined
        }
      />
      {res.error && !d ? (
        <ErrorState
          title="Couldn't load accounts."
          description={errorText(res.error)}
          onRetry={res.retry}
        />
      ) : !d ? (
        <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[132px] rounded-card" />
          ))}
        </div>
      ) : !d.rows.length ? (
        <EmptyState
          title="No accounts yet."
          description="Add your bank, MoMo or petty cash to start tracking money."
          action={
            canMove ? (
              <Button onClick={() => setQ({ add: true }, "push")}>
                Add account
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 max-sm:-mx-4 max-sm:px-4 sm:grid sm:grid-cols-2 sm:overflow-visible md:gap-4 xl:grid-cols-3 2xl:grid-cols-6 [&>*]:max-sm:w-[80%] [&>*]:max-sm:shrink-0 [&>*]:max-sm:snap-start">
            {d.rows.map((r) => (
              <AccountCard
                key={r.account.id}
                account={r.account}
                balance={r.balance}
                trend={r.trend}
                selected={r.account.id === selected?.account.id}
                onSelect={() => setQ({ account: r.account.slug })}
              />
            ))}
          </div>
          {selected ? (
            <Panel
              title={`${selected.account.name} · recent`}
              action={
                <span className="flex items-center gap-3">
                  {selected.account.kind !== "cash" ? (
                    <Link
                      href={`/finance/reconciliation/${selected.account.slug}/${periodOf(today())}`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
                    >
                      <ScaleIcon className="size-3.5" aria-hidden /> Reconcile
                    </Link>
                  ) : null}
                  <Link
                    href={`/finance/transactions?account=${selected.account.id}`}
                    className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
                  >
                    All <ArrowRightIcon className="size-3.5" aria-hidden />
                  </Link>
                </span>
              }
            >
              <DataTable
                data={recent}
                columns={columns}
                getRowId={(t) => t.id}
                caption={`${selected.account.name} recent transactions`}
                onRowClick={(t) =>
                  router.push(
                    `/finance/transactions?tx=${t.ref}&account=${t.accountId}`,
                  )
                }
                mobileCard={(t) => (
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {t.description}
                      </span>
                      <span className="block text-xs text-ink-4">
                        {formatDate(t.date, "short")} · {t.counterparty}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        t.direction === "in" && "text-success",
                      )}
                    >
                      {formatSignedRWF(
                        t.direction === "in" ? t.amount : -t.amount,
                      )}
                    </span>
                  </div>
                )}
                empty={
                  <EmptyState title="No transactions on this account yet." />
                }
              />
            </Panel>
          ) : null}
        </>
      )}
      {q.transfer && d ? (
        <TransferModal
          accounts={d.rows.map((r) => r.account)}
          fromSlug={q.from}
          onClose={() => setQ({ transfer: null, from: null })}
        />
      ) : null}
      {q.add ? (
        <AddAccountModal
          onClose={() => setQ({ add: null })}
          onAdded={(slug) => setQ({ add: null, account: slug })}
        />
      ) : null}
    </div>
  );
}

/** S42 transfer between own accounts: fee by account pair, Max = balance − fee, after-transfer preview. */
export function TransferModal({
  accounts,
  fromSlug,
  onClose,
}: {
  accounts: Account[];
  fromSlug?: string;
  onClose: () => void;
}) {
  const db = useDb();
  const first = accounts.find((a) => a.slug === fromSlug) ?? accounts[0]!;
  const [fromId, setFrom] = useState(first.id);
  const [toId, setTo] = useState(
    accounts.find((a) => a.id !== first.id && a.kind === "momo")?.id ??
      accounts.find((a) => a.id !== first.id)!.id,
  );
  const [amount, setAmount] = useState<number | null>(null);
  const [purpose, setPurpose] = useState("");
  const [date, setDate] = useState(today());
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const from = accounts.find((a) => a.id === fromId)!;
  const to = accounts.find((a) => a.id === toId)!;
  const fee = transferFee(from, to);
  const fromBal = accountBalance(db, fromId);
  const toBal = accountBalance(db, toId);
  const max = Math.max(0, fromBal - fee);
  const amt = amount ?? 0;
  const errors = {
    to: fromId === toId ? "Pick two different accounts." : undefined,
    amount: !amt
      ? "Enter an amount."
      : amt > max
        ? `Amount is more than the available ${formatRWF(max, true)}.`
        : undefined,
    purpose: !purpose.trim()
      ? "Add a purpose so the books make sense."
      : undefined,
    date: date > today() ? "Date can't be in the future." : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);
  const close = () => (amount ? setDiscard(true) : onClose());
  const submit = async () => {
    setTried(true);
    if (!valid) return;
    setBusy(true);
    try {
      const r = await financeApi.transfer({
        fromId,
        toId,
        amount: amt,
        purpose,
        date,
      });
      toastUndo(
        `Moved ${formatRWF(amt, true)} from ${from.name} to ${to.name}. Ref ${r.reference}.`,
        () => financeApi.reverseTransfer(r.transferId),
      );
      onClose();
    } catch (e) {
      notify.error("Transfer failed — no money moved.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  const option = (a: Account) => ({
    value: a.id,
    label: (
      <span className="flex w-full items-center gap-2">
        <AccountIcon kind={a.kind} className="size-6" />
        <span className="truncate">{a.name}</span>
        <span className="ml-auto pl-2 text-ink-4 tabular-nums">
          {formatRWF(accountBalance(db, a.id))}
        </span>
      </span>
    ),
  });
  return (
    <>
      <Modal
        open
        size="md"
        onOpenChange={(o) => !o && close()}
        title="Transfer between accounts"
        footer={
          <>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={busy} className="max-sm:flex-1">
              Transfer {amt ? formatRWF(amt, true) : ""} <ArrowRightIcon />
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField
            label="From"
            htmlFor="trf-from"
            helper={`Balance ${formatRWF(fromBal, true)}`}
          >
            <SimpleSelect
              id="trf-from"
              value={fromId}
              onChange={setFrom}
              options={accounts.map(option)}
              className="h-11"
            />
          </FormField>
          <div className="-my-2 flex justify-center">
            <Button
              variant="outline"
              size="icon"
              className="rounded-full"
              aria-label="Swap accounts"
              onClick={() => (setFrom(toId), setTo(fromId))}
            >
              <ArrowUpDownIcon />
            </Button>
          </div>
          <FormField
            label="To"
            htmlFor="trf-to"
            error={tried ? errors.to : undefined}
            helper={`Balance ${formatRWF(toBal, true)}`}
          >
            <SimpleSelect
              id="trf-to"
              value={toId}
              onChange={setTo}
              options={accounts.map(option)}
              className="h-11"
            />
          </FormField>
          <FormField
            label="Amount"
            htmlFor="trf-amt"
            required
            error={tried ? errors.amount : undefined}
          >
            <MoneyField
              id="trf-amt"
              size="xl"
              value={amount}
              onChange={setAmount}
              quickAmounts={[500_000, 1_000_000, 2_000_000]}
              max={max}
            />
          </FormField>
          <FormField
            label="Purpose"
            htmlFor="trf-purpose"
            required
            error={tried ? errors.purpose : undefined}
          >
            <Input
              id="trf-purpose"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Top up MoMo for weekend ticket refunds"
            />
          </FormField>
          <FormField
            label="Date"
            htmlFor="trf-date"
            error={tried ? errors.date : undefined}
            helper="Kigali time (Africa/Kigali)"
          >
            <Input
              id="trf-date"
              type="date"
              max={today()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </FormField>
          <section
            aria-label="After transfer"
            aria-live="polite"
            className="rounded-card border border-info/20 bg-info-tint p-3 text-sm"
          >
            <p className="mb-2 flex items-center gap-1.5 font-medium">
              <InfoIcon className="size-4 text-info" aria-hidden /> After
              transfer
            </p>
            <dl className="grid gap-2 sm:grid-cols-3">
              <div>
                <dt className="text-ink-3">{from.name}</dt>
                <dd className="tabular-nums">
                  {formatRWF(fromBal)} →{" "}
                  <strong>{formatRWF(fromBal - amt - fee)}</strong>
                  {fee ? (
                    <span className="block text-xs text-ink-4">
                      incl. {formatRWF(fee)} fee
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-ink-3">{to.name}</dt>
                <dd className="tabular-nums">
                  {formatRWF(toBal)} → <strong>{formatRWF(toBal + amt)}</strong>
                </dd>
              </div>
              <div>
                <dt className="text-ink-3">Bank fee</dt>
                <dd className="tabular-nums">
                  {fee ? `${formatRWF(fee)} · charged to sender` : "None"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </Modal>
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Discard this transfer?"
        description="Nothing has moved yet."
        confirmLabel="Discard"
        onConfirm={onClose}
      />
    </>
  );
}

function AddAccountModal({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (slug: string) => void;
}) {
  const [f, setF] = useState<NewAccount>({
    name: "",
    kind: "bank",
    institution: "Bank of Kigali",
    number: "",
    openingBalance: 0,
  });
  const [busy, setBusy] = useState(false);
  const providers =
    f.kind === "bank"
      ? [
          "Bank of Kigali",
          "Equity Bank Rwanda",
          "I&M Bank Rwanda",
          "Access Bank Rwanda",
          "Cogebanque",
        ]
      : f.kind === "momo"
        ? ["MTN Rwanda", "Airtel Rwanda"]
        : ["Cash box"];
  const save = async () => {
    setBusy(true);
    try {
      const a = await financeApi.createAccount(f);
      notify.success(`${a.name} added.`);
      onAdded(a.slug);
    } catch (e) {
      notify.error("Couldn't add the account.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add account"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            Add account
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <SegmentedControl
          aria-label="Account type"
          value={f.kind}
          onChange={(kind) =>
            setF({
              ...f,
              kind,
              institution:
                kind === "bank"
                  ? "Bank of Kigali"
                  : kind === "momo"
                    ? "MTN Rwanda"
                    : "Cash box",
            })
          }
          segments={[
            { value: "bank", label: "Bank" },
            { value: "momo", label: "Mobile money" },
            { value: "cash", label: "Cash" },
          ]}
        />
        <FormField
          label={
            f.kind === "bank"
              ? "Bank"
              : f.kind === "momo"
                ? "Provider"
                : "Kept in"
          }
          htmlFor="acc-inst"
        >
          <SimpleSelect
            id="acc-inst"
            value={f.institution}
            onChange={(institution) => setF({ ...f, institution })}
            options={providers.map((p) => ({ value: p, label: p }))}
          />
        </FormField>
        <FormField label="Name" htmlFor="acc-name" required>
          <Input
            id="acc-name"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            placeholder="e.g. BK Savings"
          />
        </FormField>
        <FormField label="Account or wallet number" htmlFor="acc-no">
          <Input
            id="acc-no"
            inputMode="numeric"
            value={f.number}
            onChange={(e) => setF({ ...f, number: e.target.value })}
          />
        </FormField>
        <FormField label="Opening balance today" htmlFor="acc-open">
          <MoneyField
            id="acc-open"
            value={f.openingBalance}
            onChange={(v) => setF({ ...f, openingBalance: v ?? 0 })}
          />
        </FormField>
      </div>
    </Modal>
  );
}
