"use client";

import {
  ArrowLeftIcon,
  BellIcon,
  CalendarIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  LockIcon,
  PrinterIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  UserPlusIcon,
  WrenchIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { SidePanel } from "@/components/blocks/overlays";
import {
  ErrorState,
  SuccessReceipt,
  OfflineNote,
} from "@/components/blocks/states";
import { RecordPaymentForm } from "@/components/sections/shared/payments";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ActionMenu, type ActionItem } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { MonoRef } from "@/components/ui/money";
import { Textarea } from "@/components/ui/textarea";
import { realEstateApi, useQuery } from "@/data/api";
import { requestLeaseMomo } from "@/data/remote/momo";
import { UNIT_TYPE_LABEL } from "@/data/selectors";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { DaysOverdueChip, LeaseStatusBadge, UnitStatusChip } from "./status";

/** "+250 788 123 410" → "078 *** 4410" (masked everywhere outside the tenant page). */
export const maskPhone = (p?: string) =>
  p
    ? `0${p.replace(/\D/g, "").slice(3, 5)} *** ${p.replace(/\D/g, "").slice(-4)}`
    : undefined;

type Done = { ref: string; amount: number; balanceAfter: number; sms: boolean };

/**
 * S11/S13 unit SidePanel (560, page on phone): tenant and lease, rent due, receipts; the payment
 * form swaps into the same panel (`pay`), then a receipt. Vacant units offer "Assign tenant".
 */
export function UnitPanel({
  propertySlug,
  unitLabel,
  pay,
  onPayChange,
  onClose,
  onNewLease,
}: {
  propertySlug: string;
  unitLabel: string;
  pay: boolean;
  onPayChange: (pay: boolean) => void;
  onClose: () => void;
  /** Opens the new-lease flow for this unit. */
  onNewLease?: () => void;
}) {
  const { user } = useSession();
  const router = useRouter();
  const online = useOnline();
  const q = useQuery(
    () => realEstateApi.getUnitDetail(propertySlug, unitLabel),
    [propertySlug, unitLabel],
  );
  const canRecord = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const [note, setNote] = useState("");
  const [sms, setSms] = useState(true);
  // Any typing in the payment form (note, amount, phone, ref) makes the panel ask before closing.
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const d = q.data;
  const items = d?.arrears?.items;
  const owed = items?.reduce((s, i) => s + i.balance, 0) ?? 0;
  const first = d?.tenant?.name.split(" ")[0];

  const setHold = async (hold: "maintenance" | null) => {
    if (!d) return;
    try {
      await realEstateApi.updateUnit(d.unit.id, { hold });
      notify.success(
        hold
          ? `${d.unit.label} marked as under maintenance.`
          : `${d.unit.label} is available to let again.`,
      );
    } catch (e) {
      notify.error("Couldn't update the unit.", { description: errorText(e) });
    }
  };

  const menu: ActionItem[] = d
    ? [
        ...(d.lease
          ? [
              {
                label: "Open lease",
                icon: <ExternalLinkIcon />,
                onSelect: () =>
                  router.push(`/real-estate/leases/${d.lease!.ref}`),
              },
            ]
          : []),
        ...(canEdit && d.status === "vacant"
          ? [
              {
                label: "Mark under maintenance",
                icon: <WrenchIcon />,
                onSelect: () => void setHold("maintenance"),
              },
            ]
          : []),
        ...(canEdit && d.unit.hold
          ? [
              {
                label: "Take off hold",
                icon: <LockIcon />,
                onSelect: () => void setHold(null),
              },
            ]
          : []),
      ]
    : [];

  const title = (
    <span className="flex items-center gap-2">
      {pay && !done ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to unit"
          onClick={() => onPayChange(false)}
        >
          <ArrowLeftIcon />
        </Button>
      ) : null}
      <span className="text-ink-4">Unit</span> {unitLabel}
    </span>
  );

  let body: React.ReactNode;
  if (q.error && !d)
    body = (
      <ErrorState
        title={`Couldn't load ${unitLabel}`}
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  else if (!d) body = <LinesSkeleton rows={6} />;
  else if (done)
    body = (
      <SuccessReceipt
        title={`${formatRWF(done.amount, true)} recorded`}
        description={
          <>
            Receipt <MonoRef value={done.ref} />{" "}
            {done.sms && d.tenant?.contact.phone
              ? `sent by SMS to ${maskPhone(d.tenant.contact.phone)}`
              : "saved"}
            .{" "}
            {done.balanceAfter
              ? `${formatRWF(done.balanceAfter, true)} still due.`
              : `${first ?? "The tenant"} is fully paid up.`}
          </>
        }
        actions={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline">
              <Link href={`/real-estate/rent/payments/${done.ref}`}>
                <ReceiptIcon /> View receipt
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/print/receipts/${done.ref}`} target="_blank">
                <PrinterIcon /> Print
              </Link>
            </Button>
            {done.balanceAfter ? (
              <Button variant="outline" onClick={() => setDone(null)}>
                Record another
              </Button>
            ) : null}
            <Button onClick={onClose}>Close</Button>
          </div>
        }
      />
    );
  else if (pay && d.lease && items)
    body = (
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 rounded-[12px] bg-subtle px-4 py-3">
          <div>
            <div className="text-[13px] text-ink-4">
              Total due · {d.tenant?.name}
            </div>
            <div className="text-2xl font-semibold tabular-nums">
              {formatRWF(owed, true)}
            </div>
          </div>
          {d.arrears?.daysLate ? (
            <DaysOverdueChip days={d.arrears.daysLate} />
          ) : null}
        </div>
        {!online ? (
          <OfflineNote>
            Payments can&apos;t be recorded offline. Reconnect to record this
            payment.
          </OfflineNote>
        ) : null}
        <FormField
          label="Note (optional)"
          htmlFor="pay-note"
          aside={<span className="tabular-nums">{note.length}/200</span>}
        >
          <Textarea
            id="pay-note"
            maxLength={200}
            rows={2}
            placeholder="e.g. paid by the tenant's brother"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
        <div
          onInput={() => setTouched(true)}
          className={online ? undefined : "pointer-events-none opacity-50"}
          aria-disabled={!online}
        >
          <RecordPaymentForm
            autoAccount
            requestPush={(p) => requestLeaseMomo(d.lease!.ref, p)}
            payer={d.tenant?.name ?? "the tenant"}
            items={items}
            allowCredit={false}
            methods={["momo", "airtel", "cash", "bank", "card"]}
            defaultPhone={d.tenant?.contact.phone}
            onSubmit={async (p) => {
              const r = await realEstateApi.recordLeasePayment({
                leaseId: d.lease!.id,
                amount: p.amount,
                method: p.method,
                reference: p.reference,
                date: p.date,
                phone: p.phone,
                note,
                accountId: p.accountId,
              });
              setDone({
                ref: r.ref,
                amount: r.amount,
                balanceAfter: r.balanceAfter,
                sms,
              });
              setNote("");
              toastUndo(
                `Payment of ${formatRWF(r.amount, true)} recorded for Unit ${d.unit.label}`,
                async () => {
                  await realEstateApi.reverseReceipt(r.ref);
                  setDone(null);
                  notify.info(`Payment ${r.ref} undone.`);
                },
              );
            }}
          />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="pay-sms"
            checked={sms}
            onCheckedChange={(v) => setSms(v === true)}
            disabled={!d.tenant?.contact.phone}
          />
          <Label htmlFor="pay-sms" className="text-sm font-normal">
            Send receipt to{" "}
            {d.tenant?.contact.phone
              ? maskPhone(d.tenant.contact.phone)
              : "tenant"}{" "}
            by SMS
          </Label>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-ink-4">
          <LockIcon className="size-3.5" /> Recorded by {user?.name}. Only
          Finance can reverse it later.
        </p>
      </div>
    );
  else
    body = (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
          <UnitStatusChip status={d.status} />
          <span>
            {d.property.name} · Floor {d.unit.floor} ·{" "}
            {UNIT_TYPE_LABEL[d.unit.type]} · {d.unit.sizeSqm} m²
          </span>
        </div>
        {d.lease && d.tenant ? (
          <div className="grid gap-4 rounded-[12px] border border-line p-4 sm:grid-cols-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
                Tenant
              </div>
              <div className="mt-1 truncate font-semibold">{d.tenant.name}</div>
              <div className="text-[13px] text-ink-3 tabular-nums">
                {maskPhone(d.tenant.contact.phone) ?? "No phone"}
              </div>
            </div>
            <div className="min-w-0 sm:border-l sm:border-line sm:pl-4">
              <div className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
                Lease
              </div>
              <div className="mt-1 font-semibold tabular-nums">
                Rent {formatRWF(d.lease.rent)} / month
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <LeaseStatusBadge lease={d.lease} />
                {d.arrears?.daysLate ? (
                  <DaysOverdueChip days={d.arrears.daysLate} />
                ) : null}
              </div>
              <div className="mt-1 text-xs text-ink-4">
                {formatDate(d.lease.start, "medium")} –{" "}
                {formatDate(d.lease.end, "medium")}
              </div>
            </div>
          </div>
        ) : d.status === "maintenance" ? (
          <Callout tone="warning">
            This unit is on hold for maintenance
            {d.ticket ? `: ${d.ticket.title}` : ""}. Take it off hold to let it.
          </Callout>
        ) : (
          <div className="rounded-[12px] border border-dashed border-line p-4 text-sm text-ink-3">
            <div className="font-semibold text-ink">
              Vacant · listed at {formatRWF(d.unit.rent, true)} / month
            </div>
            <p className="mt-1">
              Assign a tenant to create the lease and the rent schedule.
            </p>
          </div>
        )}
        {d.lease ? (
          <section aria-labelledby="rent-due-h" className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 id="rent-due-h" className="text-sm font-semibold">
                Rent due
              </h3>
              <Link
                href={`/real-estate/leases/${d.lease.ref}#schedule`}
                className="text-[13px] font-medium text-brand-ink hover:underline"
              >
                View schedule
              </Link>
            </div>
            {items?.length ? (
              <ul className="divide-y divide-divider rounded-[12px] border border-line">
                {items.map((i) => (
                  <li
                    key={i.id}
                    className="flex items-center gap-3 px-3 py-2.5 text-sm"
                  >
                    <CalendarIcon className="size-4 shrink-0 text-ink-4" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{i.label}</span>
                      <span className="block text-xs text-ink-4">
                        Due {formatDate(i.dueDate, "medium")}
                        {i.paid ? ` · ${formatRWF(i.paid)} paid` : ""}
                      </span>
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatRWF(i.balance)}
                    </span>
                  </li>
                ))}
                <li className="flex items-center justify-between px-3 py-2.5 text-sm font-semibold">
                  <span>Total due</span>
                  <span className="tabular-nums">{formatRWF(owed, true)}</span>
                </li>
              </ul>
            ) : (
              <p className="flex items-center gap-2 rounded-[12px] bg-success-tint px-3 py-2.5 text-sm text-success">
                <CheckCircle2Icon className="size-4" /> Nothing due. {first} is
                up to date.
              </p>
            )}
            <p className="flex items-center gap-1.5 text-xs text-ink-4">
              <ShieldCheckIcon className="size-3.5 text-success" /> Payments go
              to Finance automatically.
            </p>
          </section>
        ) : null}
        {d.receipts.length ? (
          <section aria-labelledby="receipts-h" className="flex flex-col gap-2">
            <h3 id="receipts-h" className="text-sm font-semibold">
              Recent payments
            </h3>
            <ul className="divide-y divide-divider rounded-[12px] border border-line">
              {d.receipts.slice(0, 4).map((r) => (
                <li key={r.ref}>
                  <Link
                    href={`/real-estate/rent/payments/${r.ref}`}
                    className="flex items-center gap-3 px-3 py-2 text-[13px] hover:bg-subtle"
                  >
                    <ReceiptIcon className="size-4 text-ink-4" />
                    <span className="flex-1">
                      {formatDate(r.paidAt, "medium")} ·{" "}
                      <span className="uppercase">{r.method}</span>
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatRWF(r.amount)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {!canRecord && d.lease ? (
          <Callout tone="info">
            You can view payments but not record them.
          </Callout>
        ) : null}
      </div>
    );

  const footer =
    d && !done && !pay ? (
      d.lease && owed > 0 && canRecord ? (
        <Button
          className="w-full"
          onClick={() => onPayChange(true)}
          disabled={!online}
        >
          Record payment · {formatRWF(owed, true)}
        </Button>
      ) : d.status === "vacant" && onNewLease && canRecord ? (
        <Button className="w-full" onClick={onNewLease}>
          <UserPlusIcon /> Assign tenant
        </Button>
      ) : d.lease && canEdit ? (
        <Button variant="outline" className="w-full" asChild>
          <Link href={`/real-estate/leases/${d.lease.ref}`}>
            <BellIcon /> Open lease
          </Link>
        </Button>
      ) : undefined
    ) : undefined;

  return (
    <SidePanel
      open
      dirty={pay && !done && (touched || !!note.trim())}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      fullPageOnMobile
      title={title}
      description={
        d
          ? `${d.property.name}${d.tenant ? ` · ${d.tenant.name}` : ""}`
          : undefined
      }
      headerExtra={
        menu.length ? (
          <div className="absolute top-3 right-12">
            {<ActionMenu items={menu} label={`Actions for ${unitLabel}`} />}
          </div>
        ) : undefined
      }
      footer={footer}
    >
      {body}
    </SidePanel>
  );
}
