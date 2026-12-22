"use client";
import { today } from "@/data/clock";

import { createColumnHelper } from "@tanstack/react-table";
import {
  CircleAlertIcon,
  PlusIcon,
  ReceiptIcon,
  WalletIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { KpiCard, KpiRow } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal } from "@/components/blocks/overlays";
import { NoResultsState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { METHOD_LABEL } from "@/components/sections/shared/payments";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/form-field";
import { MonoRef } from "@/components/ui/money";
import { PersonCell } from "@/components/ui/rows";
import { Skeleton } from "@/components/ui/skeleton";
import { realEstateApi, useQuery } from "@/data/api";
import { monthName, type ReceiptRow } from "@/data/selectors";
import { formatCompactRWF, formatDate, formatRWF } from "@/lib/format";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { ArrearsTable } from "./arrears-table";
import { MonthStepper } from "./overview";
import { UnitPanel } from "./unit-panel";

const SPEC = {
  tab: {
    ...parseAsEnum(["payments", "overdue"] as const),
    default: "payments" as "payments" | "overdue",
  },
  month: { ...parseAsString, default: today().slice(0, 7) },
  q: { ...parseAsString, default: "" },
  property: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  method: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  at: { ...parseAsString, default: "" },
  unit: { ...parseAsString, default: "" },
  pay: { ...parseAsString, default: "" },
};
const col = createColumnHelper<typeof dataTableFeatures, ReceiptRow>();

/** /real-estate/rent: payments received (receipts) and overdue rent; "Record payment" opens the S13 panel. */
export function RentList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const allMonths = q.month === "all";
  const receipts = useQuery(() => realEstateApi.listReceipts(), []);
  const arrears = useQuery(() => realEstateApi.listArrears(), []);
  const canRecord = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const [picking, setPicking] = useState(false);
  const payable = useQuery(
    () => (picking ? realEstateApi.listPayableLeases() : Promise.resolve([])),
    [picking],
  );
  const [pick, setPick] = useState<string>();

  const all = useMemo(() => receipts.data ?? [], [receipts.data]);
  const rows = useMemo(() => {
    const needle = q.q.trim().toLowerCase();
    return all.filter(
      (r) =>
        (allMonths || r.paidAt.startsWith(q.month)) &&
        (!q.property.length || q.property.includes(r.property.slug)) &&
        (!q.method.length || q.method.includes(r.method)) &&
        (!needle ||
          [
            r.ref,
            r.tenant.name,
            r.unit.label,
            r.property.name,
            r.reference,
          ].some((x) => x.toLowerCase().includes(needle))),
    );
  }, [all, q.month, allMonths, q.property, q.method, q.q]);
  const curMonth = allMonths ? today().slice(0, 7) : q.month;
  const monthRows = all.filter((r) => r.paidAt.startsWith(curMonth));
  const overdueTotal = (arrears.data ?? []).reduce((s, r) => s + r.balance, 0);

  const columns = col.columns([
    col.accessor("ref", {
      header: "Receipt",
      cell: (c) => <MonoRef value={c.getValue()} />,
    }),
    col.accessor((r) => r.tenant.name, {
      id: "tenant",
      header: "Tenant",
      cell: (c) => (
        <PersonCell
          name={c.getValue()}
          meta={`${c.row.original.property.name} · ${c.row.original.unit.label}`}
        />
      ),
    }),
    col.accessor("paidAt", {
      header: "Date",
      cell: (c) => formatDate(c.getValue(), "medium"),
      meta: { hideBelow: "md" },
    }),
    col.accessor(
      (r) => r.periods.map((p) => monthName(p).slice(0, 3)).join(", "),
      { id: "periods", header: "For", meta: { hideBelow: "lg" } },
    ),
    col.accessor("method", {
      header: "Method",
      cell: (c) => METHOD_LABEL[c.getValue()],
      meta: { hideBelow: "lg" },
    }),
    col.accessor("reference", {
      header: "Reference",
      cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span>,
      meta: { hideBelow: "xl" },
    }),
    col.accessor("amount", {
      header: "Amount",
      cell: (c) => (
        <span className="font-semibold tabular-nums">
          {formatRWF(c.getValue())}
        </span>
      ),
      meta: {
        numeric: true,
        footer: formatRWF(rows.reduce((s, r) => s + r.amount, 0)),
      },
    }),
  ]);

  const openPanel = (slug: string, label: string, pay = false) =>
    setQ({ at: slug, unit: label, pay: pay ? "1" : null }, "push");
  const leaseOptions = (payable.data ?? []).map((r) => ({
    value: `${r.property.slug}__${r.unit.label}`,
    label: `${r.tenant.name} · ${r.property.name} ${r.unit.label}`,
    hint: r.owed ? `${formatRWF(r.owed)} owed` : "Up to date",
  }));

  return (
    <>
      <ListPage
        title="Rent"
        description={
          !allMonths
            ? `Payments in ${monthName(q.month)}`
            : "All rent payments and overdue balances"
        }
        actions={
          <>
            <ExportMenu
              title={`Rent payments${allMonths ? "" : ` ${q.month}`}`}
              module="real-estate"
              noun="payments"
              rows={rows}
              columns={[
                { header: "Receipt", value: (r) => r.ref },
                { header: "Date", value: (r) => r.paidAt.slice(0, 10) },
                { header: "Tenant", value: (r) => r.tenant.name },
                { header: "Property", value: (r) => r.property.name },
                { header: "Unit", value: (r) => r.unit.label },
                { header: "Method", value: (r) => METHOD_LABEL[r.method] },
                { header: "Reference", value: (r) => r.reference },
                { header: "Amount", value: (r) => r.amount },
              ]}
            />
            {canRecord ? (
              <Button onClick={() => setPicking(true)}>
                <PlusIcon /> Record payment
              </Button>
            ) : null}
          </>
        }
        kpis={
          receipts.data && arrears.data ? (
            <KpiRow className="xl:grid-cols-3">
              <KpiCard
                label={`Received in ${monthName(curMonth)}`}
                icon={<WalletIcon />}
                value={formatCompactRWF(
                  monthRows.reduce((s, r) => s + r.amount, 0),
                )}
                unit="RWF"
                sub={`${monthRows.length} payments`}
              />
              <KpiCard
                label="Overdue now"
                icon={<CircleAlertIcon />}
                tone={overdueTotal ? "danger" : undefined}
                value={formatCompactRWF(overdueTotal)}
                unit="RWF"
                sub={`${arrears.data.length} tenants`}
                href="/real-estate/rent?tab=overdue"
              />
              <KpiCard
                label="Receipts shown"
                icon={<ReceiptIcon />}
                value={rows.length}
                sub={formatRWF(
                  rows.reduce((s, r) => s + r.amount, 0),
                  true,
                )}
              />
            </KpiRow>
          ) : (
            <KpiRow className="xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[112px] rounded-card" />
              ))}
            </KpiRow>
          )
        }
        toolbar={
          <ListToolbar
            chips={{
              value: q.tab,
              onChange: (tab) => setQ({ tab }),
              options: [
                {
                  value: "payments",
                  label: "Payments",
                  count: allMonths ? all.length : monthRows.length,
                },
                {
                  value: "overdue",
                  label: "Overdue",
                  count: arrears.data?.length,
                  tone: arrears.data?.length ? "warning" : undefined,
                },
              ],
            }}
            search={
              q.tab === "payments"
                ? {
                    value: q.q,
                    onChange: (v) => setQ({ q: v }),
                    placeholder: "Search receipt, tenant, unit or reference",
                  }
                : undefined
            }
            filters={
              q.tab === "payments"
                ? [
                    {
                      key: "property",
                      label: "Property",
                      value: q.property,
                      onChange: (property) => setQ({ property }),
                      options: [
                        ...new Map(
                          all.map((r) => [r.property.slug, r.property.name]),
                        ).entries(),
                      ].map(([value, label]) => ({ value, label })),
                    },
                    {
                      key: "method",
                      label: "Method",
                      value: q.method,
                      onChange: (method) => setQ({ method }),
                      options: Object.entries(METHOD_LABEL).map(
                        ([value, label]) => ({ value, label }),
                      ),
                    },
                  ]
                : []
            }
            resultCount={
              q.tab === "payments" && receipts.data ? rows.length : undefined
            }
            noun="payments"
          />
        }
        error={
          (q.tab === "payments" ? receipts.error : arrears.error) &&
          !(q.tab === "payments" ? receipts.data : arrears.data)
            ? q.tab === "payments"
              ? receipts.error
              : arrears.error
            : undefined
        }
        onRetry={q.tab === "payments" ? receipts.retry : arrears.retry}
      >
        {q.tab === "payments" ? (
          <>
            <div className="flex items-center gap-2">
              <MonthStepper
                value={curMonth}
                onChange={(m) => setQ({ month: m })}
              />
              {!allMonths ? (
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => setQ({ month: "all" })}
                >
                  All months
                </Button>
              ) : null}
            </div>
            <DataTable
              data={rows}
              columns={columns}
              getRowId={(r) => r.ref}
              loading={receipts.loading && !receipts.data}
              onRowClick={(r) =>
                router.push(`/real-estate/rent/payments/${r.ref}`)
              }
              pageSize={25}
              showFooter
              caption="Rent payments"
              empty={
                <NoResultsState
                  icon={<ReceiptIcon />}
                  what="payments"
                  description="Change the month or clear the filters."
                  onClear={() =>
                    setQ({ q: null, property: null, method: null })
                  }
                />
              }
              mobileCard={(r) => (
                <div className="flex items-center justify-between gap-3">
                  <PersonCell
                    name={r.tenant.name}
                    meta={`${r.unit.label} · ${formatDate(r.paidAt)} · ${METHOD_LABEL[r.method]}`}
                  />
                  <span className="font-semibold tabular-nums">
                    {formatRWF(r.amount)}
                  </span>
                </div>
              )}
            />
          </>
        ) : (
          <div className="rounded-card border border-line bg-surface p-4 shadow-xs">
            <ArrearsTable
              rows={arrears.data}
              loading={arrears.loading && !arrears.data}
              error={arrears.data ? undefined : arrears.error}
              onRetry={arrears.retry}
              onOpen={(r) => openPanel(r.property.slug, r.unit.label)}
              onRecordPayment={(r) =>
                openPanel(r.property.slug, r.unit.label, true)
              }
            />
          </div>
        )}
      </ListPage>
      <Modal
        open={picking}
        onOpenChange={(o) => (setPicking(o), setPick(undefined))}
        title="Record a rent payment"
        description="Pick the tenant who paid. You'll see what they owe and choose how they paid."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPicking(false)}>
              Cancel
            </Button>
            <Button
              disabled={!pick}
              onClick={() => {
                const [slug, label] = pick!.split("__");
                setPicking(false);
                setPick(undefined);
                openPanel(slug!, label!, true);
              }}
            >
              Continue
            </Button>
          </>
        }
      >
        <FormField label="Tenant and unit" htmlFor="pay-lease" required>
          {payable.loading && !payable.data?.length ? (
            <Skeleton className="h-9" />
          ) : (
            <Combobox
              id="pay-lease"
              value={pick}
              onChange={setPick}
              options={leaseOptions}
              placeholder="Search tenant or unit"
              searchPlaceholder="Name, property or unit"
            />
          )}
        </FormField>
      </Modal>
      {q.at && q.unit ? (
        <UnitPanel
          key={`${q.at}/${q.unit}`}
          propertySlug={q.at}
          unitLabel={q.unit}
          pay={q.pay === "1"}
          onPayChange={(p) => setQ({ pay: p ? "1" : null })}
          onClose={() => setQ({ at: null, unit: null, pay: null })}
        />
      ) : null}
    </>
  );
}
