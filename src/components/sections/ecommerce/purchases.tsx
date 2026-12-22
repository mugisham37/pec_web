"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckCircle2Icon,
  ClipboardListIcon,
  ClockIcon,
  PackageCheckIcon,
  PlusIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import type { Step } from "@/components/blocks/timeline";
import { DetailPanelHeader } from "@/components/sections/scaffold/detail-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/form-field";
import { PartyCell } from "@/components/ui/rows";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ecommerceApi, useQuery, type ApiError } from "@/data/api";
import { addDays, today } from "@/data/clock";
import {
  receiptBill,
  reorderQty,
  type PoView,
} from "@/data/selectors/ecommerce";
import type { PurchaseOrder } from "@/domain/ecommerce";
import { errorText, notify } from "@/lib/feedback";
import { formatCompactRWF, formatDate, formatRWF } from "@/lib/format";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { PoStatusChip, poStatusLabel, ProductThumb } from "./parts";
import { QtyStepper, StockImpactCallout } from "./stock";

const STATUSES = [
  "all",
  "draft",
  "pending-approval",
  "sent",
  "partially-received",
  "received",
  "cancelled",
] as const;
type St = (typeof STATUSES)[number];
const SPEC = {
  status: { ...parseAsEnum(STATUSES), default: "all" as St },
  view: {
    ...parseAsEnum(["orders", "bills"] as const),
    default: "orders" as "orders" | "bills",
  },
  q: { ...parseAsString, default: "" },
  supplier: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  po: { ...parseAsString, default: "", history: "push" as const },
};
const col = createColumnHelper<typeof dataTableFeatures, PoView>();
type BillRow = Awaited<
  ReturnType<typeof ecommerceApi.listPurchases>
>["bills"][number];
const bcol = createColumnHelper<typeof dataTableFeatures, BillRow>();

/** S31 purchases: KPIs, status chips, PO table and supplier bills; ?po= opens the 560 panel. */
export function PurchasesList() {
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => ecommerceApi.listPurchases(), []);
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  const d = data.data;
  const all = useMemo(
    () =>
      [...(d?.orders ?? [])].sort((a, b) => b.po.ref.localeCompare(a.po.ref)),
    [d],
  );
  const needle = q.q.trim().toLowerCase();
  const base = all.filter(
    (v) =>
      (!q.supplier.length || q.supplier.includes(v.po.supplierId)) &&
      (!needle ||
        [
          v.po.ref,
          v.supplier?.name ?? "",
          ...v.items.map((i) => i.product.name),
        ].some((x) => x.toLowerCase().includes(needle))),
  );
  const rows = base.filter(
    (v) => q.status === "all" || v.po.status === q.status,
  );
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((v) => v.po.ref, {
          id: "ref",
          header: "PO",
          cell: (c) => (
            <span className="block">
              <MonoRef value={c.getValue()} />
              <span className="block text-xs text-ink-4">
                {formatDate(c.row.original.po.orderedAt, "short")}
              </span>
            </span>
          ),
        }),
        col.accessor((v) => v.supplier?.name ?? "", {
          id: "supplier",
          header: "Supplier",
          cell: (c) => (
            <span className="block min-w-40">
              <PartyCell name={c.getValue()} />
            </span>
          ),
        }),
        col.accessor((v) => v.items.length, {
          id: "items",
          header: "Items",
          meta: { numeric: true, hideBelow: "lg" },
        }),
        col.accessor((v) => v.total, {
          id: "total",
          header: "Total",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true },
        }),
        col.accessor((v) => v.po.expectedAt, {
          id: "expected",
          header: "Expected",
          cell: (c) => (
            <span
              className={cn(
                "whitespace-nowrap",
                c.row.original.overdue && "font-medium text-danger",
              )}
            >
              {formatDate(c.getValue(), "short")}
              {c.row.original.overdue ? " · late" : ""}
            </span>
          ),
          meta: { hideBelow: "md" },
        }),
        col.accessor((v) => v.po.status, {
          id: "status",
          header: "Status",
          cell: (c) => <PoStatusChip status={c.getValue()} />,
        }),
        col.accessor((v) => v.receivedPct, {
          id: "received",
          header: "Received",
          cell: (c) => (
            <span className="flex w-24 flex-col gap-1">
              <span className="text-xs tabular-nums">
                {Math.round(c.getValue() * 100)}%
              </span>
              <ProgressBar
                value={c.getValue()}
                tone={c.getValue() >= 1 ? "success" : "brand"}
              />
            </span>
          ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor((v) => v.lastReceived ?? "", {
          id: "last",
          header: "Last received",
          cell: (c) =>
            c.getValue() ? (
              formatDate(c.getValue(), "short")
            ) : (
              <span className="text-ink-4">–</span>
            ),
          meta: { hideBelow: "xl" },
        }),
      ]),
    [],
  );
  const bcolumns = useMemo(
    () =>
      bcol.columns([
        bcol.accessor((b) => b.bill.ref, {
          id: "ref",
          header: "Bill",
          cell: (c) => <MonoRef value={c.getValue()} />,
        }),
        bcol.accessor((b) => b.po?.ref ?? "", {
          id: "po",
          header: "PO",
          cell: (c) => (
            <Link
              className="font-mono text-brand hover:underline"
              href={`/ecommerce/purchases?po=${c.getValue()}`}
            >
              {c.getValue()}
            </Link>
          ),
        }),
        bcol.accessor((b) => b.bill.supplierRef ?? "", {
          id: "inv",
          header: "Supplier invoice",
          meta: { hideBelow: "md" },
        }),
        bcol.accessor((b) => b.bill.billDate, {
          id: "date",
          header: "Billed",
          cell: (c) => formatDate(c.getValue(), "short"),
        }),
        bcol.accessor((b) => b.bill.dueDate, {
          id: "due",
          header: "Due",
          cell: (c) => formatDate(c.getValue(), "short"),
          meta: { hideBelow: "md" },
        }),
        bcol.accessor((b) => b.bill.net + b.bill.vat, {
          id: "total",
          header: "Total",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true },
        }),
        bcol.accessor((b) => b.bill.status, {
          id: "status",
          header: "Status",
          cell: (c) => (
            <Chip
              tone={c.getValue() === "paid" ? "success" : "info"}
              className="capitalize"
            >
              {c.getValue()}
            </Chip>
          ),
        }),
      ]),
    [],
  );
  const k = d?.kpis;
  return (
    <ListPage
      title="Purchases"
      count={d ? all.length : undefined}
      description={
        k
          ? `${d.suppliers.length} suppliers · ${k.open} open purchase orders · ${formatCompactRWF(k.openValue)} RWF on order`
          : "Purchase orders, receiving and supplier bills"
      }
      error={data.error && !d ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <Button asChild variant="outline">
            <Link href="/ecommerce/suppliers">Suppliers</Link>
          </Button>
          <ExportMenu
            title="Purchase orders"
            module="ecommerce"
            noun="purchase orders"
            rows={rows}
            columns={[
              { header: "Ref", value: (v) => v.po.ref },
              { header: "Supplier", value: (v) => v.supplier?.name ?? "" },
              { header: "Ordered", value: (v) => v.po.orderedAt.slice(0, 10) },
              { header: "Expected", value: (v) => v.po.expectedAt },
              { header: "Status", value: (v) => poStatusLabel(v.po.status) },
              { header: "Total", value: (v) => v.total },
              {
                header: "Received %",
                value: (v) => Math.round(v.receivedPct * 100),
              },
            ]}
          />
          {canCreate ? (
            <Button asChild>
              <Link href="/ecommerce/purchases/new">
                <PlusIcon /> New purchase order
              </Link>
            </Button>
          ) : null}
        </>
      }
      kpis={
        k ? (
          <KpiRow>
            <KpiCard
              label="Open purchase orders"
              icon={<ClipboardListIcon />}
              value={k.open}
              sub={`${formatCompactRWF(k.openValue)} RWF`}
            />
            <KpiCard
              label="Awaiting approval"
              icon={<ClockIcon />}
              value={k.awaiting}
              href="/ecommerce/purchases?status=pending-approval"
            />
            <KpiCard
              label="Received this month"
              icon={<PackageCheckIcon />}
              value={k.receivedUnits}
              unit="units"
              sub={`${formatCompactRWF(k.receivedValue)} RWF`}
            />
            <KpiCard
              label="Overdue"
              icon={<TriangleAlertIcon />}
              value={k.overdue}
              sub={`${formatCompactRWF(k.overdueValue)} RWF`}
            />
          </KpiRow>
        ) : undefined
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Search PO, supplier or product",
          }}
          chips={
            q.view === "orders"
              ? {
                  options: STATUSES.map((s) => ({
                    value: s,
                    label: s === "all" ? "All" : poStatusLabel(s),
                    count: base.filter((v) => s === "all" || v.po.status === s)
                      .length,
                  })),
                  value: q.status,
                  onChange: (v) => setQ({ status: v }),
                  label: "Status",
                }
              : undefined
          }
          filters={[
            {
              key: "supplier",
              label: "Supplier",
              options: (d?.suppliers ?? []).map((s) => ({
                value: s.supplier.id,
                label: s.supplier.name,
              })),
              value: q.supplier,
              onChange: (v) => setQ({ supplier: v }),
            },
          ]}
          view={{
            options: [
              { value: "orders", label: "Purchase orders" },
              { value: "bills", label: `Supplier bills` },
            ],
            value: q.view,
            onChange: (v) => setQ({ view: v }),
          }}
          resultCount={
            d ? (q.view === "orders" ? rows.length : d.bills.length) : undefined
          }
          noun={q.view === "orders" ? "purchase orders" : "bills"}
        />
      }
      panel={
        q.po ? (
          <SidePanel
            open
            size="md"
            fullPageOnMobile
            onOpenChange={(o) => !o && setQ({ po: "" })}
            title={<span className="sr-only">Purchase order {q.po}</span>}
          >
            <PoBody poRef={q.po} />
          </SidePanel>
        ) : null
      }
    >
      {q.view === "bills" ? (
        <DataTable
          data={(d?.bills ?? []).filter(
            (b) =>
              !q.supplier.length || q.supplier.includes(b.po?.supplierId ?? ""),
          )}
          columns={bcolumns}
          getRowId={(b) => b.bill.id}
          loading={data.loading && !d}
          pageSize={20}
          caption="Supplier bills from purchase orders"
          mobileCard={(b) => (
            <div className="flex items-center justify-between gap-2">
              <span>
                <MonoRef value={b.bill.ref} />
                <span className="block text-xs text-ink-4">
                  {b.po?.ref} · due {formatDate(b.bill.dueDate, "short")}
                </span>
              </span>
              <span className="font-semibold tabular-nums">
                {formatRWF(b.bill.net + b.bill.vat)}
              </span>
            </div>
          )}
          empty={
            <EmptyState
              icon={<ClipboardListIcon />}
              title="No supplier bills yet"
              description="Bills are created when you receive goods."
            />
          }
        />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(v) => v.po.id}
          loading={data.loading && !d}
          onRowClick={(v) => setQ({ po: v.po.ref })}
          activeRowId={all.find((v) => v.po.ref === q.po)?.po.id}
          rowTone={(v) => (v.overdue ? "danger" : undefined)}
          pageSize={15}
          caption="Purchase orders"
          mobileCard={(v) => (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <MonoRef value={v.po.ref} />
                <span className="font-semibold tabular-nums">
                  {formatRWF(v.total)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{v.supplier?.name}</span>
                <PoStatusChip status={v.po.status} />
              </div>
              <div className="text-xs text-ink-4">
                Expected {formatDate(v.po.expectedAt, "short")} ·{" "}
                {Math.round(v.receivedPct * 100)}% received
              </div>
            </div>
          )}
          empty={
            all.length ? (
              <NoResultsState
                icon={<ClipboardListIcon />}
                what="purchase orders"
                onClear={() => setQ({ status: null, q: null, supplier: null })}
              />
            ) : (
              <EmptyState
                icon={<ClipboardListIcon />}
                title="No purchase orders yet"
                description="Order stock from a supplier to start."
                action={
                  canCreate ? (
                    <Button asChild>
                      <Link href="/ecommerce/purchases/new">
                        <PlusIcon /> New purchase order
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            )
          }
        />
      )}
    </ListPage>
  );
}

function poSteps(po: PurchaseOrder, approver?: string): Step[] {
  const order = [
    "draft",
    "pending-approval",
    "sent",
    "partially-received",
    "received",
  ] as const;
  const idx = order.indexOf(po.status as (typeof order)[number]);
  const st = (i: number): Step["state"] =>
    po.status === "cancelled"
      ? "upcoming"
      : i < idx || (i === idx && po.status === "received")
        ? "done"
        : i === idx
          ? "current"
          : "upcoming";
  return [
    {
      label: "Draft",
      meta: formatDate(po.orderedAt, "short"),
      state: idx >= 0 ? "done" : "upcoming",
    },
    {
      label: "Approved",
      meta: po.approvedAt
        ? `${formatDate(po.approvedAt, "short")}${approver ? ` (${approver})` : ""}`
        : undefined,
      state: po.approvedAt ? "done" : st(1),
    },
    {
      label: "Sent",
      meta: po.sentAt ? formatDate(po.sentAt, "short") : undefined,
      state: po.sentAt ? (idx > 2 ? "done" : st(2)) : "upcoming",
    },
    { label: "Received", state: idx >= 3 ? st(idx === 3 ? 3 : 4) : "upcoming" },
  ];
}

/** PO detail: tracker, supplier, lines with received / damaged, bills, and the next action. */
export function PoBody({ poRef }: { poRef: string }) {
  const q = useQuery(() => ecommerceApi.getPurchaseOrder(poRef), [poRef]);
  const canEdit = useCan("ecommerce", "edit", { department: "ecommerce" });
  const [cancel, setCancel] = useState(false);
  const [problem, setProblem] = useState(false);
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState title="This purchase order doesn't exist." />
    ) : (
      <ErrorState
        title="Couldn't load the purchase order"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  const d = q.data;
  const po = d.po;
  const open = po.status === "sent" || po.status === "partially-received";
  return (
    <div className="flex flex-col gap-5">
      <DetailPanelHeader
        refText={po.ref}
        status={<PoStatusChip status={po.status} />}
        tracker={
          po.status === "cancelled" ? undefined : poSteps(po, d.approverName)
        }
        actions={
          canEdit
            ? [
                ...(po.status === "draft"
                  ? [
                      {
                        label: "Submit",
                        onSelect: async () => {
                          try {
                            await ecommerceApi.submitPurchaseOrder(po.id);
                            notify.success(`${po.ref} submitted`);
                          } catch (e) {
                            notify.error("Couldn't submit.", {
                              description: errorText(e),
                            });
                          }
                        },
                      },
                    ]
                  : []),
                ...(open
                  ? [
                      {
                        label: "Report problem to supplier",
                        onSelect: () => setProblem(true),
                      },
                    ]
                  : []),
                ...(po.status !== "received" &&
                po.status !== "cancelled" &&
                po.status !== "partially-received"
                  ? [
                      {
                        label: "Cancel purchase order",
                        danger: true,
                        onSelect: () => setCancel(true),
                      },
                    ]
                  : []),
              ]
            : []
        }
      />
      {d.overdue ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-[12px] border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          <AlertTriangleIcon className="size-4" aria-hidden /> Expected{" "}
          {formatDate(po.expectedAt, "short")} · not yet received
        </p>
      ) : null}
      {d.supplier ? (
        <Link
          href={`/ecommerce/suppliers/${d.supplier.slug}`}
          className="flex items-center justify-between gap-3 rounded-[12px] border border-line p-3 hover:bg-subtle"
        >
          <PartyCell name={d.supplier.name} meta={`TIN ${d.supplier.tin}`} />
          <span className="text-right text-xs text-ink-4">
            Payment terms
            <span className="block text-sm font-semibold text-ink">
              {d.supplier.paymentTermsDays} days
            </span>
          </span>
        </Link>
      ) : null}
      <section aria-label="Lines">
        <h3 className="mb-2 font-semibold">Items</h3>
        <ul className="divide-y divide-line">
          {d.items.map((it) => (
            <li
              key={it.line.variantId}
              className="flex items-center gap-3 py-2.5"
            >
              <ProductThumb product={it.product} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {it.product.name}
                </div>
                <div className="text-xs text-ink-4">
                  {it.line.receivedQty}/{it.line.qty} received
                  {it.line.damagedQty ? (
                    <span className="text-danger">
                      {" "}
                      · {it.line.damagedQty} damaged (not paid)
                    </span>
                  ) : null}
                </div>
              </div>
              <span className="text-sm text-ink-3 max-sm:hidden tabular-nums">
                {it.line.qty} × {formatRWF(it.line.unitCost)}
              </span>
              <span className="w-24 text-right text-sm font-medium tabular-nums">
                {formatRWF(it.line.qty * it.line.unitCost)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-semibold">
          <span>Total (ex VAT)</span>
          <span className="tabular-nums">{formatRWF(d.total)} RWF</span>
        </div>
      </section>
      {d.bills.length ? (
        <section aria-label="Supplier bills">
          <h3 className="mb-2 font-semibold">Supplier bills</h3>
          {d.bills.map((b) => (
            <Link
              key={b.id}
              href={`/finance/bills?bill=${b.ref}`}
              className="flex items-center justify-between rounded-[12px] border border-line p-3 text-sm hover:bg-subtle"
            >
              <span>
                <MonoRef value={b.ref} />{" "}
                <span className="text-ink-4">
                  · {b.supplierRef ?? "no invoice no."} · due{" "}
                  {formatDate(b.dueDate, "short")}
                </span>
              </span>
              <span className="font-semibold tabular-nums">
                {formatRWF(b.net + b.vat)}
              </span>
            </Link>
          ))}
        </section>
      ) : null}
      {open && canEdit ? (
        <Button asChild size="lg">
          <Link href={`/ecommerce/purchases/${po.ref}/receive`}>
            <PackageCheckIcon /> Receive goods
          </Link>
        </Button>
      ) : null}
      {po.status === "pending-approval" ? (
        <p className="flex items-center gap-2 text-sm text-ink-3">
          <ClockIcon className="size-4" aria-hidden /> Waiting for approval
          {d.approvals[0] ? ` · step ${d.approvals[0].step ?? 1}` : ""}. It goes
          to the supplier once approved.
        </p>
      ) : null}
      {cancel ? (
        <CancelPoModal po={po} onClose={() => setCancel(false)} />
      ) : null}
      {problem ? (
        <ProblemModal
          po={po}
          supplier={d.supplier?.name ?? "the supplier"}
          onClose={() => setProblem(false)}
        />
      ) : null}
    </div>
  );
}

function CancelPoModal({
  po,
  onClose,
}: {
  po: PurchaseOrder;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string>();
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Cancel ${po.ref}?`}
      description="The supplier is told the order is off. Nothing was received, so no bill is created."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await ecommerceApi.cancelPurchaseOrder(po.id, reason);
                notify.success(`${po.ref} cancelled`);
                onClose();
              } catch (e) {
                setErr(errorText(e));
              }
            }}
          >
            <XIcon /> Cancel PO
          </Button>
        </>
      }
    >
      <FormField label="Reason" htmlFor="po-cx" required error={err}>
        <Textarea
          id="po-cx"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </Modal>
  );
}
function ProblemModal({
  po,
  supplier,
  onClose,
}: {
  po: PurchaseOrder;
  supplier: string;
  onClose: () => void;
}) {
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState<string>();
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Report a problem to the supplier"
      description={`${po.ref} · ${supplier}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              try {
                await ecommerceApi.reportSupplierProblem(po.id, msg);
                notify.success(`Sent to ${supplier}`);
                onClose();
              } catch (e) {
                setErr(errorText(e));
              }
            }}
          >
            Send
          </Button>
        </>
      }
    >
      <FormField label="What's wrong?" htmlFor="po-pr" required error={err}>
        <Textarea
          id="po-pr"
          rows={4}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="1 unit arrived with a cracked case. Please credit or replace."
        />
      </FormField>
    </Modal>
  );
}

/** PO page (phone / deep link). */
export function PoPage({ poRef }: { poRef: string }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/ecommerce/purchases"
        className="text-sm text-ink-3 hover:underline"
      >
        ← Purchases
      </Link>
      <Panel>
        <PoBody poRef={poRef} />
      </Panel>
    </div>
  );
}

/** S31 receive mode: arrived and damaged per line, back-order, supplier invoice no., bill preview. */
export function ReceivePo({ poRef }: { poRef: string }) {
  const router = useRouter();
  const q = useQuery(() => ecommerceApi.getPurchaseOrder(poRef), [poRef]);
  const [arrived, setArrived] = useState<Record<string, number>>({});
  const [damaged, setDamaged] = useState<Record<string, number>>({});
  const [backOrder, setBackOrder] = useState(true);
  const [inv, setInv] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load the purchase order"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={10} />;
  const d = q.data;
  const po = d.po;
  if (po.status !== "sent" && po.status !== "partially-received")
    return (
      <ErrorState
        title={`${po.ref} is ${poStatusLabel(po.status).toLowerCase()}`}
        description="Only sent purchase orders can be received."
        action={
          <Button asChild variant="outline">
            <Link href={`/ecommerce/purchases?po=${po.ref}`}>Open the PO</Link>
          </Button>
        }
      />
    );
  const lines = d.items.map((it, i) => {
    const left = it.line.qty - it.line.receivedQty - (it.line.damagedQty ?? 0);
    const a = arrived[it.line.variantId] ?? left;
    const dmg = Math.min(damaged[it.line.variantId] ?? 0, a);
    return {
      it,
      left,
      arrived: a,
      damaged: dmg,
      good: a - dmg,
      stock: d.stock[i]!,
    };
  });
  const bill = receiptBill(
    lines.map((l) => ({ good: l.good, unitCost: l.it.line.unitCost })),
  );
  const short = lines.reduce((s, l) => s + Math.max(0, l.left - l.arrived), 0);
  const terms = d.supplier?.paymentTermsDays ?? 30;
  const submit = async () => {
    if (!inv.trim())
      return setErr(
        "Enter the supplier invoice number from the delivery note.",
      );
    if (!lines.some((l) => l.arrived > 0))
      return setErr("Nothing arrived? Enter the quantities received.");
    setErr(undefined);
    setBusy(true);
    try {
      const r = await ecommerceApi.receivePurchaseOrder(po.id, {
        lines: lines.map((l) => ({
          variantId: l.it.line.variantId,
          arrived: l.arrived,
          damaged: l.damaged,
        })),
        backOrder,
        supplierInvoiceNo: inv,
        note,
      });
      notify.success(
        `${r.added} units added to stock`,
        `Bill ${r.bill?.ref ?? ""} for ${formatRWF(r.total)} RWF created in Finance${r.damaged ? ` · ${r.damaged} damaged not paid` : ""}.`,
      );
      router.push(`/ecommerce/purchases?po=${po.ref}`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 max-md:pb-24">
      <div>
        <Link
          href={`/ecommerce/purchases?po=${po.ref}`}
          className="text-sm text-ink-3 hover:underline"
        >
          ← {po.ref}
        </Link>
        <h1 className="mt-1 text-[28px] font-semibold">Receive goods</h1>
        <p className="text-sm text-ink-3">
          {d.supplier?.name} · ordered {formatDate(po.orderedAt, "short")} ·
          expected {formatDate(po.expectedAt, "short")}
        </p>
      </div>
      <Panel title="What arrived">
        <ul className="divide-y divide-line">
          {lines.map((l) => (
            <li
              key={l.it.line.variantId}
              className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center"
            >
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumb product={l.it.product} size="sm" />
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {l.it.product.name}
                  </div>
                  <div className="text-xs text-ink-4">
                    {l.left} expected · {formatRWF(l.it.line.unitCost)} each (ex
                    VAT)
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-start gap-1">
                <span className="text-xs text-ink-4">Received now</span>
                <QtyStepper
                  value={l.arrived}
                  min={0}
                  max={l.left}
                  label={`Received ${l.it.product.name}`}
                  size="sm"
                  onChange={(n) =>
                    setArrived({ ...arrived, [l.it.line.variantId]: n })
                  }
                />
                <span
                  className={cn(
                    "text-xs",
                    l.arrived < l.left ? "text-warning" : "text-success",
                  )}
                >
                  {l.arrived < l.left ? (
                    `${l.left - l.arrived} short`
                  ) : (
                    <>
                      <CheckCircle2Icon className="inline size-3" aria-hidden />{" "}
                      Complete
                    </>
                  )}
                </span>
              </div>
              <div className="flex flex-col items-start gap-1">
                <span className="text-xs text-ink-4">Damaged</span>
                <QtyStepper
                  value={l.damaged}
                  min={0}
                  max={l.arrived}
                  label={`Damaged ${l.it.product.name}`}
                  size="sm"
                  onChange={(n) =>
                    setDamaged({ ...damaged, [l.it.line.variantId]: n })
                  }
                />
                <span className="text-xs text-danger">
                  {l.damaged
                    ? `${l.damaged} not added to stock, not paid`
                    : " "}
                </span>
              </div>
              <div className="text-right text-sm font-semibold tabular-nums">
                {formatRWF(l.good * l.it.line.unitCost)}
              </div>
            </li>
          ))}
        </ul>
        {short > 0 ? (
          <label className="mt-3 flex items-center gap-3 rounded-[12px] bg-subtle p-3 text-sm">
            <Switch checked={backOrder} onCheckedChange={setBackOrder} />
            <span className="flex-1">
              Keep the {short} short unit{short > 1 ? "s" : ""} on order
              (back-order)
              <span className="block text-xs text-ink-4">
                {backOrder
                  ? "PO stays open as Partially received"
                  : "Short units are cancelled and the PO closes"}
              </span>
            </span>
          </label>
        ) : null}
      </Panel>
      <StockImpactCallout
        changes={lines
          .filter((l) => l.good > 0)
          .map((l) => ({
            product: l.it.product,
            from: l.stock.onHand,
            to: l.stock.onHand + l.good,
            reorderAt: l.it.product.lowStockAt,
          }))}
      />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel title="Delivery note">
          <div className="flex flex-col gap-4">
            <FormField
              label="Supplier invoice no."
              htmlFor="inv"
              required
              error={err}
            >
              <Input
                id="inv"
                value={inv}
                onChange={(e) => setInv(e.target.value)}
                placeholder="INV-TS-8841"
              />
            </FormField>
            <FormField label="Note" htmlFor="rnote">
              <Textarea
                id="rnote"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="1 box crushed on arrival"
              />
            </FormField>
          </div>
        </Panel>
        <Panel title="Supplier bill (preview)">
          <ul className="flex flex-col gap-1 text-sm">
            {lines
              .filter((l) => l.good > 0)
              .map((l) => (
                <li
                  key={l.it.line.variantId}
                  className="flex justify-between gap-2"
                >
                  <span className="truncate text-ink-3">
                    {l.it.product.name} · {l.good} ×{" "}
                    {formatRWF(l.it.line.unitCost)}
                  </span>
                  <span className="tabular-nums">
                    {formatRWF(l.good * l.it.line.unitCost)}
                  </span>
                </li>
              ))}
          </ul>
          <div className="mt-3 flex flex-col gap-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatRWF(bill.net)}</span>
            </div>
            <div className="flex justify-between">
              <span>VAT 18%</span>
              <span className="tabular-nums">{formatRWF(bill.vat)}</span>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <span>Bill total</span>
              <span className="tabular-nums">{formatRWF(bill.total)} RWF</span>
            </div>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
            <CalendarIcon className="size-3.5" aria-hidden /> Due{" "}
            {formatDate(addDays(today(), terms), "medium")}{" "}
            {terms ? `(${terms} days)` : "(on receipt)"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-success">
            <ShieldCheckIcon className="size-3.5" aria-hidden /> A supplier bill
            is created in Finance for good items only.
          </p>
        </Panel>
      </div>
      <div className="flex justify-end gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-(--bottom-nav) max-md:z-30 max-md:border-t max-md:border-line max-md:bg-surface/95 max-md:px-4 max-md:py-3 max-md:backdrop-blur [&>*]:max-md:flex-1">
        <Button variant="outline" asChild>
          <Link href={`/ecommerce/purchases?po=${po.ref}`}>Cancel</Link>
        </Button>
        <Button onClick={() => void submit()} disabled={busy}>
          <PackageCheckIcon /> Confirm receipt · update stock
        </Button>
      </div>
    </div>
  );
}

/** New purchase order: supplier, lines (prefilled from low stock), expected date; submit or save draft. */
export function NewPurchaseOrder() {
  const router = useRouter();
  const inv = useQuery(() => ecommerceApi.getInventory(), []);
  const sup = useQuery(() => ecommerceApi.listSuppliers(), []);
  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState<
    { variantId: string; qty: number; unitCost: number }[]
  >([]);
  const [expected, setExpected] = useState(addDays(today(), 4));
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  if (!inv.data || !sup.data)
    return inv.error ? (
      <ErrorState title="Couldn't load products" onRetry={inv.retry} />
    ) : (
      <LinesSkeleton rows={8} />
    );
  const rows = inv.data.rows.filter((r) => r.product.status === "active");
  const ofSupplier = rows.filter((r) => r.product.supplierId === supplierId);
  const total = lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
  const pickSupplier = (id: string) => {
    setSupplierId(id);
    const s = sup.data!.find((x) => x.supplier.id === id)?.supplier;
    if (s?.leadTimeDays) setExpected(addDays(today(), s.leadTimeDays));
    setLines(
      rows
        .filter((r) => r.product.supplierId === id && r.state !== "in-stock")
        .map((r) => ({
          variantId: r.variantId,
          qty: reorderQty(r),
          unitCost: r.product.cost,
        })),
    );
  };
  const save = async (submit: boolean) => {
    if (!supplierId) return setErr("Choose a supplier.");
    if (!lines.length) return setErr("Add at least one product.");
    setBusy(true);
    try {
      const { po } = await ecommerceApi.createPurchaseOrder({
        supplierId,
        lines,
        expectedAt: expected,
        submit,
      });
      notify.success(
        `${po.ref} ${po.status === "sent" ? "sent to the supplier" : po.status === "draft" ? "saved as draft" : "sent for approval"}`,
      );
      router.push(`/ecommerce/purchases?po=${po.ref}`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 max-md:pb-24">
      <div>
        <Link
          href="/ecommerce/purchases"
          className="text-sm text-ink-3 hover:underline"
        >
          ← Purchases
        </Link>
        <h1 className="mt-1 text-[28px] font-semibold">New purchase order</h1>
      </div>
      <Panel>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Supplier"
            htmlFor="po-sup"
            required
            helper="Low-stock products from this supplier are added for you."
          >
            <Combobox
              id="po-sup"
              value={supplierId}
              onChange={pickSupplier}
              placeholder="Choose supplier"
              options={sup.data.map((s) => ({
                value: s.supplier.id,
                label: s.supplier.name,
                hint: s.supplier.leadTimeDays
                  ? `Lead time ${s.supplier.leadTimeDays} days`
                  : undefined,
              }))}
            />
          </FormField>
          <FormField label="Expected delivery" htmlFor="po-exp" required>
            <IsoDatePicker
              id="po-exp"
              min={today()}
              value={expected}
              onChange={setExpected}
            />
          </FormField>
        </div>
      </Panel>
      <Panel title="Products">
        {lines.length ? (
          <ul className="divide-y divide-line">
            {lines.map((l, i) => {
              const r = rows.find((x) => x.variantId === l.variantId)!;
              return (
                <li
                  key={l.variantId}
                  className="flex flex-wrap items-center gap-3 py-3"
                >
                  <ProductThumb product={r.product} size="sm" />
                  <div className="min-w-40 flex-1">
                    <div className="text-sm font-medium">{r.product.name}</div>
                    <div className="text-xs text-ink-4">
                      {r.available} available · reorder at{" "}
                      {r.product.lowStockAt}
                    </div>
                  </div>
                  <QtyStepper
                    value={l.qty}
                    min={1}
                    label={`Quantity of ${r.product.name}`}
                    size="sm"
                    onChange={(n) =>
                      setLines(
                        lines.map((x, j) => (j === i ? { ...x, qty: n } : x)),
                      )
                    }
                  />
                  <div className="w-32">
                    <MoneyField
                      aria-label={`Unit cost of ${r.product.name}`}

                      value={l.unitCost}
                      onChange={(v) =>
                        setLines(
                          lines.map((x, j) =>
                            j === i ? { ...x, unitCost: v ?? 0 } : x,
                          ),
                        )
                      }
                    />
                  </div>
                  <span className="w-24 text-right text-sm font-semibold tabular-nums">
                    {formatRWF(l.qty * l.unitCost)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${r.product.name}`}
                    onClick={() => setLines(lines.filter((_, j) => j !== i))}
                  >
                    <XIcon />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-[12px] border border-dashed border-line px-4 py-6 text-center text-sm text-ink-4">
            {supplierId
              ? "Nothing from this supplier is low. Add a product below."
              : "Choose a supplier first."}
          </p>
        )}
        {supplierId ? (
          <div className="mt-3 max-w-sm">
            <Select
              value=""
              onValueChange={(vid) => {
                const r = rows.find((x) => x.variantId === vid)!;
                setLines([
                  ...lines,
                  {
                    variantId: vid,
                    qty: reorderQty(r),
                    unitCost: r.product.cost,
                  },
                ]);
              }}
            >
              <SelectTrigger aria-label="Add product">
                <SelectValue placeholder="+ Add product" />
              </SelectTrigger>
              <SelectContent>
                {(ofSupplier.length ? ofSupplier : rows)
                  .filter(
                    (r) => !lines.some((l) => l.variantId === r.variantId),
                  )
                  .map((r) => (
                    <SelectItem key={r.variantId} value={r.variantId}>
                      {r.product.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <div className="mt-4 flex justify-between border-t border-line pt-3 font-semibold">
          <span>Total (ex VAT)</span>
          <span className="tabular-nums">{formatRWF(total)} RWF</span>
        </div>
        {err ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {err}
          </p>
        ) : null}
      </Panel>
      <div className="flex justify-end gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-(--bottom-nav) max-md:z-30 max-md:border-t max-md:border-line max-md:bg-surface/95 max-md:px-4 max-md:py-3 [&>*]:max-md:flex-1">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void save(false)}
        >
          Save draft
        </Button>
        <Button disabled={busy} onClick={() => void save(true)}>
          Submit purchase order
        </Button>
      </div>
    </div>
  );
}
