"use client";

import {
  BellIcon,
  CalendarIcon,
  CircleAlertIcon,
  KeyRoundIcon,
  PrinterIcon,
  ReceiptIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan } from "@/components/auth/session";
import { DetailGrid, ListCard, Panel } from "@/components/blocks/cards";
import { EntityHeader } from "@/components/blocks/entity-header";
import { ErrorState, NotFoundState } from "@/components/blocks/states";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ActivityPanel } from "@/components/sections/shared/activity";
import { SendRemindersModal } from "@/components/sections/shared/payments";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { KeyValueRow } from "@/components/ui/rows";
import { MonoRef } from "@/components/ui/money";
import { realEstateApi, useQuery, type ApiError } from "@/data/api";
import { errorText } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { maskPhone } from "./unit-panel";
import { DaysOverdueChip, LeaseProgressCell, LeaseStatusBadge } from "./status";
import { useEffect } from "react";
import { NewLeaseFlow, LEASE_STEPS, type LeaseStep } from "./new-lease";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";

const STATE_CHIP = {
  paid: ["success", "Paid"],
  partial: ["warning", "Part paid"],
  overdue: ["danger", "Overdue"],
  due: ["warning", "Due today"],
  upcoming: ["neutral", "Upcoming"],
} as const;

/** /real-estate/leases/[ref]: terms, rent schedule (#schedule), payments, move-in and activity. */
export function LeaseDetail({ leaseRef }: { leaseRef: string }) {
  const router = useRouter();
  const q = useQuery(() => realEstateApi.getLease(leaseRef), [leaseRef]);
  const canRecord = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const [remind, setRemind] = useState(false);
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This lease doesn't exist."
        action={
          <Button asChild variant="outline">
            <Link href="/real-estate/properties">Back to properties</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the lease"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={10} />;
  const {
    lease: l,
    unit,
    property,
    tenant,
    schedule,
    arrears,
    receipts,
    landlord,
  } = q.data;
  const unitHref = `/real-estate/properties/${property.slug}?unit=${encodeURIComponent(unit.label)}`;
  const owed = arrears.owedNow;
  return (
    <DetailPage
      header={
        <EntityHeader
          name={tenant.name}
          title={`${tenant.name} · ${unit.label}`}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <MonoRef value={l.ref} copy />{" "}
              <Link
                href={`/real-estate/properties/${property.slug}`}
                className="hover:underline"
              >
                {property.name}
              </Link>{" "}
              · {formatDate(l.start, "medium")} – {formatDate(l.end, "medium")}
            </span>
          }
          chips={
            <>
              <LeaseStatusBadge lease={l} />
              {arrears.daysLate ? (
                <DaysOverdueChip days={arrears.daysLate} />
              ) : null}
            </>
          }
          actions={
            <>
              {canEdit && arrears.overdue ? (
                <Button variant="outline" onClick={() => setRemind(true)}>
                  <BellIcon /> Send reminder
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => window.print()}>
                <PrinterIcon /> Print lease
              </Button>
              {canRecord && owed ? (
                <Button onClick={() => router.push(`${unitHref}&pay=1`)}>
                  <WalletIcon /> Record payment
                </Button>
              ) : null}
            </>
          }
        />
      }
      mobileActions={
        canRecord && owed ? (
          <Button onClick={() => router.push(`${unitHref}&pay=1`)}>
            Record payment · {formatRWF(owed)}
          </Button>
        ) : undefined
      }
      aside={
        <>
          <Panel title="Balance" icon={<WalletIcon />}>
            <div className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-3">Owed now</span>
                <span className="font-semibold tabular-nums">
                  {formatRWF(owed, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">Of which overdue</span>
                <span
                  className={`font-semibold tabular-nums ${arrears.overdue ? "text-danger" : ""}`}
                >
                  {formatRWF(arrears.overdue, true)}
                </span>
              </div>
              <LeaseProgressCell lease={l} />
            </div>
          </Panel>
          <Panel title="Tenant" icon={<KeyRoundIcon />}>
            <DetailGrid>
              <KeyValueRow label="Name">{tenant.name}</KeyValueRow>
              <KeyValueRow label="Phone">
                {maskPhone(tenant.contact.phone) ?? "–"}
              </KeyValueRow>
              <KeyValueRow label="Email">
                {tenant.contact.email ?? "–"}
              </KeyValueRow>
              <KeyValueRow label={tenant.kind === "company" ? "TIN" : "ID"}>
                {tenant.tin ?? tenant.idNumber ?? "–"}
              </KeyValueRow>
              <KeyValueRow label="Landlord">
                {landlord?.name ?? "–"}
              </KeyValueRow>
            </DetailGrid>
          </Panel>
        </>
      }
    >
      <Panel title="Terms" icon={<CalendarIcon />}>
        <DetailGrid className="md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0">
          <KeyValueRow label="Rent">
            {formatRWF(l.rent, true)}{" "}
            {l.frequency === "monthly" ? "per month" : l.frequency}
          </KeyValueRow>
          <KeyValueRow label="Service charge">
            {l.serviceCharge
              ? `${formatRWF(l.serviceCharge, true)} per month`
              : "None"}
          </KeyValueRow>
          <KeyValueRow label="Due day">{l.dueDay} of each period</KeyValueRow>
          <KeyValueRow label="Deposit">
            {formatRWF(l.deposit, true)}
          </KeyValueRow>
          <KeyValueRow label="Late fee">
            {l.lateFee
              ? `${l.lateFee.bps / 100}% after ${l.lateFee.afterDays} days`
              : "Company rule: 5% after 10 days"}
          </KeyValueRow>
          <KeyValueRow label="Renewal reminder">
            {l.renewalReminderDays
              ? `${l.renewalReminderDays} days before the end`
              : "60 days before the end"}
          </KeyValueRow>
          {l.moveIn ? (
            <KeyValueRow label="Move-in">
              {formatDate(l.moveIn.date, "medium")} · {l.moveIn.keys} keys ·{" "}
              {l.moveIn.checklist.length} checks passed
            </KeyValueRow>
          ) : null}
          {l.notes ? <KeyValueRow label="Notes">{l.notes}</KeyValueRow> : null}
        </DetailGrid>
      </Panel>
      <section id="schedule" className="scroll-mt-24">
        <ListCard
          title="Rent schedule"
          icon={<CalendarIcon />}
          count={schedule.length}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">
                Charges on this lease and their status
              </caption>
              <thead className="text-xs text-ink-4">
                <tr className="border-b border-line">
                  <th className="py-2 text-left font-medium">Charge</th>
                  <th className="py-2 text-left font-medium">Due</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium max-sm:hidden">
                    Paid
                  </th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider tabular-nums">
                {schedule.map((s) => {
                  const [tone, label] = STATE_CHIP[s.state];
                  return (
                    <tr
                      key={s.invoice.id}
                      className={
                        s.state === "overdue" ? "bg-danger-tint/40" : undefined
                      }
                    >
                      <td className="py-2">{s.label}</td>
                      <td className="py-2">
                        {formatDate(s.invoice.dueDate, "medium")}
                      </td>
                      <td className="py-2 text-right">
                        {formatRWF(s.invoice.amount)}
                      </td>
                      <td className="py-2 text-right max-sm:hidden">
                        {formatRWF(s.paid)}
                      </td>
                      <td className="py-2 text-right">
                        <Chip tone={tone} dot>
                          {label}
                        </Chip>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ListCard>
      </section>
      <ListCard title="Payments" icon={<ReceiptIcon />} count={receipts.length}>
        {receipts.length ? (
          <ul className="divide-y divide-divider">
            {receipts.map((r) => (
              <li key={r.ref}>
                <Link
                  href={`/real-estate/rent/payments/${r.ref}`}
                  className="flex items-center gap-3 py-2.5 text-sm hover:bg-subtle"
                >
                  <MonoRef value={r.ref} />
                  <span className="flex-1 text-ink-3">
                    {formatDate(r.paidAt, "medium")}
                  </span>
                  <span className="text-xs uppercase text-ink-4">
                    {r.method}
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatRWF(r.amount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 py-3 text-sm text-ink-4">
            <CircleAlertIcon className="size-4" /> No payments yet.
          </p>
        )}
      </ListCard>
      <ActivityPanel entity={{ type: "lease", id: l.id }} entityRef={l.ref} />
      {remind ? (
        <SendRemindersModal
          open
          onOpenChange={setRemind}
          recipients={[
            {
              id: l.id,
              name: tenant.name,
              phone: tenant.contact.phone,
              email: tenant.contact.email,
              amount: arrears.overdue,
              daysLate: arrears.daysLate,
            },
          ]}
          onSend={(ids, ch, msg) =>
            realEstateApi.sendRentReminders(ids, ch, msg)
          }
        />
      ) : null}
    </DetailPage>
  );
}

const NEW_SPEC = {
  property: { ...parseAsString, default: "" },
  unit: { ...parseAsString, default: "" },
  step: { ...parseAsEnum(LEASE_STEPS), default: "tenant" as LeaseStep },
};

/** /real-estate/leases/new: the full-page lease flow (phones, Tenants list "New tenant"). */
export function NewLeasePage() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(NEW_SPEC);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [q.step]);
  return (
    <NewLeaseFlow
      variant="page"
      propertySlug={q.property || undefined}
      unitLabel={q.unit || undefined}
      onUnitChange={(property, unit) => setQ({ property, unit, step: null })}
      step={q.step}
      onStepChange={(step) => setQ({ step }, "push")}
      onClose={() =>
        router.push(
          q.property
            ? `/real-estate/properties/${q.property}`
            : "/real-estate/properties",
        )
      }
      onCreated={(r) =>
        router.push(
          r.collectNow
            ? `/real-estate/properties/${r.propertySlug}?unit=${encodeURIComponent(r.unitLabel)}&pay=1`
            : `/real-estate/leases/${r.lease.ref}`,
        )
      }
    />
  );
}
