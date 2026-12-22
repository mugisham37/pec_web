"use client";

import { useState } from "react";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import { MoneyRow, TotalRow } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { realEstateApi, useMutation, useQuery } from "@/data/api";
import { addDays, addMonths, today } from "@/data/clock";
import type { Lease } from "@/domain/real-estate";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";

/** Renew: a follow-on lease from the day after the current end (S14 "Renew lease"). */
export function RenewLeaseModal({
  lease,
  tenantName,
  onClose,
}: {
  lease: Lease;
  tenantName: string;
  onClose: () => void;
}) {
  const [months, setMonths] = useState(12);
  const [rent, setRent] = useState<number | null>(lease.rent);
  const [error, setError] = useState<string>();
  const run = useMutation(realEstateApi.renewLease);
  const start = addDays(lease.end, 1);
  const end = addDays(addMonths(start, months || 0), -1);
  const submit = async () => {
    if (!months || months < 1 || months > 120)
      return setError("Lease length must be 1 to 120 months.");
    if (!rent) return setError("Rent must be more than 0 RWF.");
    try {
      const l = await run.run(lease.id, { months, rent });
      notify.success(
        `Lease renewed until ${formatDate(l.end, "medium")}`,
        `${tenantName} · ${l.ref}`,
      );
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Renew lease"
      description={`${tenantName} · current lease ends ${formatDate(lease.end, "medium")}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={run.pending}>
            {run.pending ? "Renewing…" : "Renew lease"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Length" htmlFor="renew-months" helper="Months">
          <Input
            id="renew-months"
            type="number"
            min={1}
            max={120}
            value={months || ""}
            onChange={(e) => (
              setMonths(Number(e.target.value)),
              setError(undefined)
            )}
          />
        </FormField>
        <FormField
          label="Monthly rent"
          htmlFor="renew-rent"
          helper={`Now ${formatRWF(lease.rent, true)}`}
        >
          <MoneyField
            id="renew-rent"
            value={rent}
            onChange={(v) => (setRent(v), setError(undefined))}
          />
        </FormField>
      </div>
      <p className="mt-3 rounded-control bg-subtle px-3 py-2 text-sm text-ink-3">
        New term {formatDate(start, "medium")} →{" "}
        {months ? formatDate(end, "medium") : "–"}. No new deposit; the current
        one carries over.
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

/** Give notice / end lease (SidePanel 560): move-out date, reason and the deposit refund estimate. */
export function EndLeasePanel({
  lease,
  tenantName,
  onClose,
}: {
  lease: Lease;
  tenantName: string;
  onClose: () => void;
}) {
  const [moveOut, setMoveOut] = useState(
    lease.end < addDays(today(), 30) ? lease.end : addDays(today(), 30),
  );
  const [by, setBy] = useState<"tenant" | "landlord">("tenant");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{
    reason?: string;
    moveOut?: string;
    form?: string;
  }>({});
  const run = useMutation(realEstateApi.endLease);
  const refund = useQuery(
    () =>
      realEstateApi
        .listTenancies()
        .then((rows) => rows.find((r) => r.lease.id === lease.id)),
    [lease.id],
  );
  const submit = async () => {
    const e: typeof errors = {};
    if (!reason.trim()) e.reason = "Add a reason for ending the lease.";
    if (!moveOut) e.moveOut = "Choose the move-out date.";
    else if (moveOut > lease.end)
      e.moveOut = `Move-out can't be after ${formatDate(lease.end, "medium")}.`;
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      const r = await run.run(lease.id, { moveOut, reason, by });
      notify.success(
        r.ended
          ? `Lease ${lease.ref} ended`
          : `Notice recorded · moving out ${formatDate(moveOut, "medium")}`,
        r.cancelledCharges
          ? `${r.cancelledCharges} future rent charge${r.cancelledCharges === 1 ? "" : "s"} cancelled.`
          : undefined,
      );
      onClose();
    } catch (err) {
      setErrors({ form: errorText(err) });
    }
  };
  const row = refund.data;
  const held = row?.deposit ?? 0;
  const owed = row?.overdue ?? 0;
  return (
    <SidePanel
      open
      dirty={!!reason.trim()}
      onOpenChange={(o) => !o && onClose()}
      title="Give notice / end lease"
      description={`${tenantName} · ${lease.ref}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={run.pending}>
            {run.pending
              ? "Saving…"
              : moveOut <= today()
                ? "End lease now"
                : "Record notice"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Notice given by">
          <SegmentedControl
            aria-label="Notice given by"
            value={by}
            onChange={setBy}
            segments={[
              { value: "tenant", label: "Tenant" },
              { value: "landlord", label: "Landlord / PEC" },
            ]}
          />
        </FormField>
        <FormField
          label="Move-out date"
          htmlFor="move-out"
          required
          error={errors.moveOut}
          helper={`Lease ends ${formatDate(lease.end, "medium")}. Today or earlier ends it now.`}
        >
          <IsoDatePicker
            id="move-out"
            value={moveOut}
            onChange={setMoveOut}
          />
        </FormField>
        <FormField
          label="Reason"
          htmlFor="end-reason"
          required
          error={errors.reason}
        >
          <Textarea
            id="end-reason"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Moving to a bigger unit"
          />
        </FormField>
        <section
          aria-label="Deposit refund"
          className="rounded-card border border-line p-4"
        >
          <h3 className="mb-2 text-sm font-semibold">
            Deposit refund estimate
          </h3>
          <MoneyRow label="Deposit held" amount={held || lease.deposit} />
          <MoneyRow label="Rent still overdue" amount={-owed} signed />
          <TotalRow
            label="Refund at move-out"
            amount={Math.max(0, (held || lease.deposit) - owed)}
          />
          <p className="mt-2 text-xs text-ink-4">
            Finance pays the refund after the move-out inspection. Damages found
            at inspection are deducted.
          </p>
        </section>
        {errors.form ? (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        ) : null}
      </div>
    </SidePanel>
  );
}

