"use client";

import {
  BellIcon,
  FileTextIcon,
  KeyRoundIcon,
  LogOutIcon,
  ReceiptIcon,
  RefreshCwIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useCan } from "@/components/auth/session";
import { DetailGrid, ListCard, Panel } from "@/components/blocks/cards";
import { EntityHeader } from "@/components/blocks/entity-header";
import { ErrorState, NotFoundState } from "@/components/blocks/states";
import { ActivityTimeline } from "@/components/blocks/timeline";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { SendRemindersModal } from "@/components/sections/shared/payments";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { MonoRef } from "@/components/ui/money";
import { KeyValueRow, StatTile } from "@/components/ui/rows";
import { realEstateApi, useQuery, type ApiError } from "@/data/api";
import { errorText } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { parseAsString, useQueryStates } from "@/lib/url-state";
import { EndLeasePanel, RenewLeaseModal } from "./lease-actions";
import { LeasePeriodCell, TenancyChip } from "./status";
import { maskPhone, UnitPanel } from "./unit-panel";

const SPEC = {
  renew: { ...parseAsString, default: "" },
  end: { ...parseAsString, default: "" },
  at: { ...parseAsString, default: "" },
  unit: { ...parseAsString, default: "" },
  pay: { ...parseAsString, default: "" },
};

/** /real-estate/tenants/[slug]: contact, every lease (renew / end / pay), receipts and activity. */
export function TenantDetail({ slug }: { slug: string }) {
  const q = useQuery(() => realEstateApi.getTenantDetail(slug), [slug]);
  const [p, setP] = useQueryStates(SPEC);
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const [remind, setRemind] = useState(false);
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This tenant doesn't exist."
        action={
          <Button asChild variant="outline">
            <Link href="/real-estate/tenants">Back to tenants</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the tenant"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={10} />;
  const { tenant: t, leases, receipts, activity } = q.data;
  const current = leases.find((l) => l.status !== "ended") ?? leases[0];
  const owed = leases.reduce((s, l) => s + l.owed, 0);
  const overdue = leases.reduce((s, l) => s + l.overdue, 0);
  const deposit = leases
    .filter((l) => l.status !== "ended")
    .reduce((s, l) => s + l.deposit, 0);
  const pay = (l: (typeof leases)[number]) =>
    setP({ at: l.property.slug, unit: l.unit.label, pay: "1" }, "push");
  const byRef = (ref: string) => leases.find((l) => l.lease.ref === ref);
  const renewing = p.renew ? byRef(p.renew) : undefined;
  const ending = p.end ? byRef(p.end) : undefined;
  return (
    <DetailPage
      header={
        <EntityHeader
          name={t.name}
          title={t.name}
          subtitle={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{t.kind === "company" ? "Company" : "Individual"}</span>
              {t.contact.phone ? (
                <span>{maskPhone(t.contact.phone)}</span>
              ) : null}
              {t.contact.email ? <span>{t.contact.email}</span> : null}
            </span>
          }
          chips={current ? <TenancyChip status={current.status} /> : undefined}
          actions={
            <>
              {canEdit && overdue ? (
                <Button variant="outline" onClick={() => setRemind(true)}>
                  <BellIcon /> Send reminder
                </Button>
              ) : null}
              {canCreate && current && owed ? (
                <Button onClick={() => pay(current)}>
                  <WalletIcon /> Record payment
                </Button>
              ) : null}
            </>
          }
        />
      }
      mobileActions={
        canCreate && current && owed ? (
          <Button onClick={() => pay(current)}>
            Record payment · {formatRWF(owed)}
          </Button>
        ) : undefined
      }
      aside={
        <>
          <Panel title="Balance" icon={<WalletIcon />}>
            <div className="grid grid-cols-2 gap-3">
              <StatTile label="Owed now" value={formatRWF(owed, true)} />
              <StatTile
                label="Overdue"
                value={formatRWF(overdue, true)}
                tone={overdue ? "danger" : undefined}
              />
              <StatTile label="Deposit held" value={formatRWF(deposit, true)} />
              <StatTile label="Leases" value={String(leases.length)} />
            </div>
          </Panel>
          <Panel title="Contact" icon={<UserIcon />}>
            <DetailGrid>
              <KeyValueRow label="Phone">
                {maskPhone(t.contact.phone) ?? "–"}
              </KeyValueRow>
              <KeyValueRow label="Email">{t.contact.email ?? "–"}</KeyValueRow>
              <KeyValueRow label={t.kind === "company" ? "TIN" : "National ID"}>
                {t.tin ?? t.idNumber ?? "–"}
              </KeyValueRow>
              <KeyValueRow label="Tenant since">
                {leases.length
                  ? formatDate(leases.at(-1)!.lease.start, "medium")
                  : "–"}
              </KeyValueRow>
            </DetailGrid>
          </Panel>
        </>
      }
    >
      <ListCard title="Leases" icon={<KeyRoundIcon />} count={leases.length}>
        <ul className="divide-y divide-divider">
          {leases.map((l) => (
            <li
              key={l.lease.id}
              className="flex flex-col gap-3 py-3 md:flex-row md:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/real-estate/leases/${l.lease.ref}`}
                    className="font-medium hover:underline"
                  >
                    {l.property.name} · {l.unit.label}
                  </Link>
                  <TenancyChip status={l.status} />
                  {l.lease.renewalOf ? <Chip tone="info">Renewal</Chip> : null}
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-4">
                  <MonoRef value={l.lease.ref} />{" "}
                  {formatRWF(l.lease.rent, true)} / month
                  {l.lease.notice
                    ? ` · Moving out ${formatDate(l.lease.notice.moveOut, "medium")} (${l.lease.notice.reason})`
                    : ""}
                </p>
              </div>
              <div className="md:w-52">
                <LeasePeriodCell lease={l.lease} />
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 md:justify-end">
                {canCreate && l.owed && l.status !== "ended" ? (
                  <Button size="sm" variant="outline" onClick={() => pay(l)}>
                    <WalletIcon /> Pay {formatRWF(l.owed)}
                  </Button>
                ) : null}
                {canEdit &&
                (l.status === "active" ||
                  l.status === "ending" ||
                  l.status === "overdue" ||
                  l.status === "partial") ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setP({ renew: l.lease.ref })}
                    >
                      <RefreshCwIcon /> Renew
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setP({ end: l.lease.ref })}
                    >
                      <LogOutIcon /> End
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </ListCard>
      <ListCard title="Payments" icon={<ReceiptIcon />} count={receipts.length}>
        {receipts.length ? (
          <ul className="divide-y divide-divider">
            {receipts.slice(0, 12).map((r) => (
              <li key={r.ref}>
                <Link
                  href={`/real-estate/rent/payments/${r.ref}`}
                  className="flex items-center gap-3 py-2.5 text-sm hover:bg-subtle"
                >
                  <span className="min-w-0 flex-1">
                    <MonoRef value={r.ref} />
                    <span className="block truncate text-xs text-ink-3">
                      {formatDate(r.paidAt, "medium")} · {r.unit.label} ·{" "}
                      <span className="uppercase">{r.method}</span>
                    </span>
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatRWF(r.amount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-sm text-ink-4">No payments yet.</p>
        )}
      </ListCard>
      <Panel title="Activity" icon={<FileTextIcon />}>
        {activity.length ? (
          <ActivityTimeline
            items={activity.map((e) => ({ id: e.id, actor: e.actor, action: e.summary, time: formatDate(e.at, "medium") }))}
          />
        ) : (
          <p className="text-sm text-ink-4">Nothing recorded yet.</p>
        )}
      </Panel>
      {renewing ? (
        <RenewLeaseModal
          lease={renewing.lease}
          tenantName={t.name}
          onClose={() => setP({ renew: null })}
        />
      ) : null}
      {ending ? (
        <EndLeasePanel
          lease={ending.lease}
          tenantName={t.name}
          onClose={() => setP({ end: null })}
        />
      ) : null}
      {remind ? (
        <SendRemindersModal
          open
          onOpenChange={setRemind}
          recipients={leases
            .filter((l) => l.overdue)
            .map((l) => ({
              id: l.lease.id,
              name: t.name,
              phone: t.contact.phone,
              email: t.contact.email,
              amount: l.overdue,
              daysLate: l.daysLate,
            }))}
          onSend={(ids, ch, msg) =>
            realEstateApi.sendRentReminders(ids, ch, msg)
          }
        />
      ) : null}
      {p.at && p.unit ? (
        <UnitPanel
          key={`${p.at}/${p.unit}`}
          propertySlug={p.at}
          unitLabel={p.unit}
          pay={p.pay === "1"}
          onPayChange={(x) => setP({ pay: x ? "1" : null })}
          onClose={() => setP({ at: null, unit: null, pay: null })}
        />
      ) : null}
    </DetailPage>
  );
}
