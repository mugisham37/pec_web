"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertTriangleIcon,
  BanIcon,
  CheckIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  PrinterIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  TruckIcon,
  WalletIcon,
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
import { Modal, SidePanel } from "@/components/blocks/overlays";
import type { BoardColumn } from "@/components/blocks/schedule";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import { type Step } from "@/components/blocks/timeline";
import { DetailPanelHeader } from "@/components/sections/scaffold/detail-page";
import { KanbanPage } from "@/components/sections/scaffold/kanban-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { PaperDocument } from "@/components/blocks/documents";
import { InvoicePaper } from "@/components/sections/finance/invoices";
import { PaymentCollector } from "@/components/sections/shared/payments";
import { PrintLayout } from "@/components/shell/layouts";
import { Logo } from "@/components/ui/identity";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { MoneyRow, TotalRow } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ecommerceApi, useQuery, type ApiError } from "@/data/api";
import { today } from "@/data/clock";
import {
  delayMinutes,
  moveBlocker,
  ORDER_STEPS,
  orderSummary,
  type ShopOrderView,
} from "@/data/selectors/ecommerce";
import type { Order } from "@/domain/ecommerce";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatPercent, formatRWF } from "@/lib/format";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { EtaCell, OrderMobileCard } from "./overview";
import {
  maskPhone,
  OrderProgressDots,
  OrderStatusChip,
  orderStatusLabel,
  PaymentChip,
  ProductThumb,
} from "./parts";

const RIDERS = ["Fabrice Niyonzima", "Eric K.", "Jean Claude M.", "Didier H."];
const TABS = [
  "all",
  "pending",
  "confirmed",
  "processing",
  "dispatched",
  "delivered",
  "cancelled",
] as const;
type Tab = (typeof TABS)[number];
const SPEC = {
  status: { ...parseAsEnum(TABS), default: "all" as Tab },
  view: {
    ...parseAsEnum(["table", "board"] as const),
    default: "table" as "table" | "board",
  },
  q: { ...parseAsString, default: "" },
  payment: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  area: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  rider: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  order: { ...parseAsString, default: "", history: "push" as const },
};
const NEXT: Partial<Record<Order["status"], Order["status"]>> = {
  pending: "confirmed",
  confirmed: "processing",
  processing: "dispatched",
  dispatched: "delivered",
};
const NEXT_LABEL: Partial<Record<Order["status"], string>> = {
  pending: "Confirm order",
  confirmed: "Mark packed",
  processing: "Dispatch",
  dispatched: "Mark delivered",
};
const BOARD: BoardColumn[] = [
  { id: "pending", name: "Pending", color: "var(--warning-fill)" },
  { id: "confirmed", name: "Confirmed", color: "var(--info)" },
  { id: "processing", name: "Packed", color: "var(--info)" },
  { id: "dispatched", name: "Dispatched", color: "var(--brand)" },
  { id: "delivered", name: "Delivered today", color: "var(--success)" },
];
const tabLabel = (t: Tab) =>
  t === "all" ? "All" : orderStatusLabel(t as Order["status"]);
const payKey = (o: Order) =>
  o.paymentStatus === "paid"
    ? "paid"
    : o.paymentMethod === "cod"
      ? "cod"
      : "unpaid";

const col = createColumnHelper<typeof dataTableFeatures, ShopOrderView>();

/** Moves an order one status with Undo; asks for a rider or payment when the move needs one. */
function useOrderMoves() {
  const [modal, setModal] = useState<
    { kind: "rider" | "pay" | "cancel" | "delay"; v: ShopOrderView } | undefined
  >();
  const move = async (v: ShopOrderView, to: Order["status"]) => {
    const o = v.order;
    const block = moveBlocker(o, to);
    if (block) {
      if (to === "dispatched" && !o.riderName)
        return setModal({ kind: "rider", v });
      if (block.startsWith("Can't move to Delivered"))
        return setModal({ kind: "pay", v });
      return notify.error(block);
    }
    try {
      const r = await ecommerceApi.setOrderStatus(o.id, to);
      toastUndo(`${o.ref} moved to ${orderStatusLabel(to)}`, () =>
        ecommerceApi.restoreOrder(r.before),
      );
    } catch (e) {
      notify.error("Couldn't move the order.", { description: errorText(e) });
    }
  };
  const modals = modal ? (
    modal.kind === "rider" ? (
      <RiderModal v={modal.v} onClose={() => setModal(undefined)} dispatch />
    ) : modal.kind === "pay" ? (
      <CollectModal v={modal.v} onClose={() => setModal(undefined)} deliver />
    ) : modal.kind === "delay" ? (
      <DelayModal v={modal.v} onClose={() => setModal(undefined)} />
    ) : (
      <CancelModal v={modal.v} onClose={() => setModal(undefined)} />
    )
  ) : null;
  return { move, open: setModal, modals };
}

/** S27 orders: status tabs, table or board, ?order= opens the 560 panel (a page on phones). */
export function OrdersList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => ecommerceApi.listOrders(), []);
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  const canEdit = useCan("ecommerce", "edit", { department: "ecommerce" });
  const moves = useOrderMoves();
  const all = useMemo(
    () =>
      [...(data.data ?? [])].sort((a, b) =>
        b.order.ref.localeCompare(a.order.ref),
      ),
    [data.data],
  );
  const needle = q.q.trim().toLowerCase();
  const base = all.filter(
    (v) =>
      (!q.payment.length || q.payment.includes(payKey(v.order))) &&
      (!q.area.length || q.area.includes(v.order.deliveryArea)) &&
      (!q.rider.length || q.rider.includes(v.order.riderName ?? "")) &&
      (!needle ||
        [
          v.order.ref,
          v.customer?.name ?? "",
          v.customer?.contact.phone ?? "",
          v.order.deliveryArea,
        ].some((x) => x.toLowerCase().includes(needle))),
  );
  const count = (t: Tab) =>
    t === "all"
      ? base.length
      : base.filter((v) =>
          t === "cancelled"
            ? v.order.status === "cancelled" || v.order.status === "returned"
            : v.order.status === t,
        ).length;
  const rows = base.filter(
    (v) =>
      q.status === "all" ||
      v.order.status === q.status ||
      (q.status === "cancelled" && v.order.status === "returned"),
  );
  const pending = all.filter((v) => v.order.status === "pending").length;
  const dispatched = all.filter((v) => v.order.status === "dispatched").length;
  const delayed = all.filter((v) => v.delayed).length;
  const areas = [...new Set(all.map((v) => v.order.deliveryArea))].sort();

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((v) => v.order.ref, {
          id: "ref",
          header: "Order",
          cell: (c) => (
            <span className="block">
              <MonoRef value={c.getValue()} />
              <span className="block text-xs text-ink-4">
                {formatDate(c.row.original.order.placedAt, "short")}
              </span>
            </span>
          ),
        }),
        col.accessor((v) => v.customer?.name ?? "Walk-in", {
          id: "customer",
          header: "Customer",
          cell: (c) => (
            <span className="flex min-w-44 items-center gap-2">
              <PersonAvatar name={c.getValue()} />
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {c.getValue()}
                </span>
                <span className="block text-xs text-ink-4">
                  {c.row.original.order.deliveryArea}
                </span>
              </span>
            </span>
          ),
        }),
        col.accessor((v) => v.units, {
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
        col.accessor((v) => payKey(v.order), {
          id: "payment",
          header: "Payment",
          cell: (c) => <PaymentChip order={c.row.original.order} />,
        }),
        col.accessor((v) => v.step, {
          id: "progress",
          header: "Progress",
          cell: (c) =>
            c.row.original.order.status === "cancelled" ||
            c.row.original.order.status === "returned" ? (
              <OrderStatusChip status={c.row.original.order.status} />
            ) : (
              <OrderProgressDots
                step={c.getValue()}
                late={c.row.original.delayed}
                status={c.row.original.order.status}
              />
            ),
          meta: { hideBelow: "md" },
        }),
        col.accessor((v) => v.order.riderName ?? "", {
          id: "rider",
          header: "Rider",
          cell: (c) =>
            c.getValue() ? (
              <span className="flex items-center gap-2 whitespace-nowrap">
                <PersonAvatar name={c.getValue()} size="xs" />
                {c.getValue()}
              </span>
            ) : (
              <span className="text-ink-4">–</span>
            ),
          meta: { hideBelow: "xl" },
        }),
        col.display({
          id: "eta",
          header: "ETA",
          cell: (c) => <EtaCell v={c.row.original} />,
        }),
      ]),
    [],
  );

  const boardItems = base
    .filter(
      (v) =>
        v.order.status !== "cancelled" &&
        v.order.status !== "returned" &&
        (v.order.status !== "delivered" ||
          (v.order.deliveredAt ?? "").slice(0, 10) === today()),
    )
    .map((v) => ({
      id: v.order.id,
      name: v.order.ref,
      column: v.order.status,
      v,
    }));

  const panelV = q.order ? all.find((v) => v.order.ref === q.order) : undefined;
  return (
    <>
      <ListPage
        title="Orders"
        count={data.data ? all.length : undefined}
        description={
          data.data
            ? `${pending} pending · ${dispatched} dispatched · ${delayed} delayed`
            : "Customer orders, payment and delivery"
        }
        error={data.error && !data.data ? data.error : undefined}
        onRetry={data.retry}
        actions={
          <>
            <ExportMenu
              title="Orders"
              module="ecommerce"
              noun="orders"
              rows={rows}
              columns={[
                { header: "Ref", value: (v) => v.order.ref },
                { header: "Date", value: (v) => v.order.placedAt.slice(0, 10) },
                { header: "Customer", value: (v) => v.customer?.name ?? "" },
                { header: "Area", value: (v) => v.order.deliveryArea },
                { header: "Units", value: (v) => v.units },
                { header: "Total", value: (v) => v.total },
                { header: "Status", value: (v) => v.order.status },
                { header: "Payment", value: (v) => v.order.paymentStatus },
                { header: "Rider", value: (v) => v.order.riderName ?? "" },
              ]}
            />
            {canCreate ? (
              <Button asChild>
                <Link href="/ecommerce/orders/new">
                  <PlusIcon /> New order
                </Link>
              </Button>
            ) : null}
          </>
        }
        toolbar={
          <ListToolbar
            search={{
              value: q.q,
              onChange: (v) => setQ({ q: v }),
              placeholder: "Order ref, customer or phone",
            }}
            chips={{
              options: TABS.map((t) => ({
                value: t,
                label: t === "cancelled" ? "Cancelled / returned" : tabLabel(t),
                count: count(t),
              })),
              value: q.status,
              onChange: (v) => setQ({ status: v }),
              label: "Status",
            }}
            filters={[
              {
                key: "payment",
                label: "Payment",
                options: [
                  { value: "paid", label: "Paid" },
                  { value: "unpaid", label: "Unpaid" },
                  { value: "cod", label: "COD" },
                ],
                value: q.payment,
                onChange: (v) => setQ({ payment: v }),
              },
              {
                key: "area",
                label: "Area",
                options: areas.map((a) => ({ value: a, label: a })),
                value: q.area,
                onChange: (v) => setQ({ area: v }),
              },
              {
                key: "rider",
                label: "Rider",
                options: RIDERS.map((a) => ({ value: a, label: a })),
                value: q.rider,
                onChange: (v) => setQ({ rider: v }),
              },
            ]}
            view={{
              options: [
                { value: "table", label: "Table" },
                { value: "board", label: "Board" },
              ],
              value: q.view,
              onChange: (v) => setQ({ view: v }),
            }}
            resultCount={data.data ? rows.length : undefined}
            noun="orders"
          />
        }
        panel={
          q.order ? (
            <SidePanel
              open
              size="md"
              fullPageOnMobile
              onOpenChange={(o) => !o && setQ({ order: "" })}
              title={<span className="sr-only">Order {q.order}</span>}
              footer={
                panelV ? (
                  <OrderActions v={panelV} moves={moves} canEdit={canEdit} />
                ) : undefined
              }
            >
              <OrderBody orderRef={q.order} moves={moves} />
            </SidePanel>
          ) : null
        }
      >
        {q.view === "board" ? (
          <KanbanPage
            loading={data.loading && !data.data}
            error={undefined}
            onRetry={data.retry}
            columns={BOARD}
            items={boardItems}
            onMove={(id, column) => {
              const v = all.find((x) => x.order.id === id);
              if (!v) return;
              if (!canEdit) return notify.error("You can only view orders.");
              void moves.move(v, column as Order["status"]);
            }}
            renderCard={(item) => (
              <button
                type="button"
                className="block w-full pr-7 text-left"
                onClick={() => setQ({ order: item.v.order.ref })}
              >
                <OrderBoardCard v={item.v} />
              </button>
            )}
            empty={
              <EmptyState
                icon={<ShoppingCartIcon />}
                title="No live orders"
                description="New orders show up here as soon as they're placed."
              />
            }
          />
        ) : (
          <DataTable
            data={rows}
            columns={columns}
            getRowId={(v) => v.order.id}
            loading={data.loading && !data.data}
            activeRowId={panelV?.order.id}
            onRowClick={(v) => setQ({ order: v.order.ref })}
            rowTone={(v) => (v.delayed ? "warning" : undefined)}
            mobileCard={(v) => <OrderMobileCard v={v} />}
            pageSize={12}
            caption="Orders"
            empty={
              all.length ? (
                <NoResultsState
                  icon={<ShoppingCartIcon />}
                  what="orders"
                  onClear={() =>
                    setQ({
                      status: null,
                      q: null,
                      payment: null,
                      area: null,
                      rider: null,
                    })
                  }
                />
              ) : (
                <EmptyState
                  icon={<ShoppingCartIcon />}
                  title="No orders yet"
                  description="Orders from the phone, walk-ins and the shop appear here."
                  action={
                    canCreate ? (
                      <Button
                        onClick={() => router.push("/ecommerce/orders/new")}
                      >
                        <PlusIcon /> New order
                      </Button>
                    ) : undefined
                  }
                />
              )
            }
          />
        )}
      </ListPage>
      {moves.modals}
    </>
  );
}

type Moves = ReturnType<typeof useOrderMoves>;

/** Footer actions: Collect payment (unpaid) and the next step; COD can't be delivered unpaid. */
function OrderActions({
  v,
  moves,
  canEdit,
}: {
  v: ShopOrderView;
  moves: Moves;
  canEdit: boolean;
}) {
  const o = v.order;
  const next = NEXT[o.status];
  if (!canEdit) return null;
  const unpaid = o.paymentStatus === "unpaid" && o.paymentMethod !== "invoice";
  const deliverBlocked = next === "delivered" && unpaid;
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex w-full flex-wrap gap-2 [&>*]:flex-1">
        {unpaid && o.status !== "cancelled" && o.status !== "returned" ? (
          <Button
            variant="outline"
            onClick={() => moves.open({ kind: "pay", v })}
          >
            <WalletIcon /> Collect payment
          </Button>
        ) : null}
        {next ? (
          <Button
            onClick={() => void moves.move(v, next)}
            disabled={deliverBlocked}
            aria-describedby={deliverBlocked ? `blk-${o.id}` : undefined}
          >
            <CheckIcon /> {NEXT_LABEL[o.status]}
          </Button>
        ) : o.status === "delivered" ? (
          <Button asChild variant="outline">
            <Link href={`/ecommerce/returns?new=${o.ref}`}>
              <RotateCcwIcon /> Start a return
            </Link>
          </Button>
        ) : null}
      </div>
      <p id={`blk-${o.id}`} className="text-center text-xs text-ink-4">
        {deliverBlocked
          ? "Collect the COD payment first. Delivery unlocks once it's in."
          : next === "delivered"
            ? "Next: Delivered → customer gets an SMS receipt"
            : next === "dispatched" && !o.riderName && !o.pickup
              ? "Dispatch asks you to assign a rider"
              : null}
      </p>
    </div>
  );
}

/** The order itself: tracker, delay, parties, items, note, totals, delivery. Shared by panel and page. */
export function OrderBody({
  orderRef,
  moves,
}: {
  orderRef: string;
  moves: Moves;
}) {
  const q = useQuery(() => ecommerceApi.getOrder(orderRef), [orderRef]);
  const canEdit = useCan("ecommerce", "edit", { department: "ecommerce" });
  const [note, setNote] = useState<string>();
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This order doesn't exist."
        description={`${orderRef} may have been discarded as a draft.`}
      />
    ) : (
      <ErrorState
        title="Couldn't load the order"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  const d = q.data;
  const o = d.order;
  const sum = orderSummary(o);
  const late = delayMinutes(o);
  const stamps = [o.confirmedAt, o.packedAt, o.dispatchedAt, o.deliveredAt];
  const closed = o.status === "cancelled" || o.status === "returned";
  const steps: Step[] = ORDER_STEPS.map((label, i) => ({
    label,
    meta: stamps[i] ? formatDate(stamps[i]!, "time") : undefined,
    state: closed
      ? "upcoming"
      : i + 1 < d.step || (i + 1 === d.step && o.status === "delivered")
        ? "done"
        : i + 1 === d.step
          ? "current"
          : "upcoming",
  }));
  const actions = canEdit
    ? [
        ...(o.status !== "delivered" && !closed && !o.pickup
          ? [
              {
                label: o.riderName ? "Change rider" : "Assign rider",
                onSelect: () => moves.open({ kind: "rider", v: d }),
              },
            ]
          : []),
        ...(o.paymentStatus === "unpaid" &&
        (o.paymentMethod === "momo" || o.paymentMethod === "airtel") &&
        !closed &&
        d.customer?.contact.phone
          ? [
              {
                label: "Send payment link",
                onSelect: () =>
                  void ecommerceApi
                    .sendPaymentLink(o.id, d.customer!.contact.phone!)
                    .then(
                      (r) => notify.success(`Payment link sent to ${r.phone}`),
                      (e) =>
                        notify.error("Couldn't send the link.", {
                          description: errorText(e),
                        }),
                    ),
              },
            ]
          : []),
        ...(o.status === "dispatched"
          ? [
              {
                label: "Report a delay",
                onSelect: () => moves.open({ kind: "delay", v: d }),
              },
            ]
          : []),
        ...(o.status !== "delivered" && o.status !== "dispatched" && !closed
          ? [
              {
                label: "Cancel order",
                danger: true,
                onSelect: () => moves.open({ kind: "cancel", v: d }),
              },
            ]
          : []),
      ]
    : [];
  const saveNote = async () => {
    if (note === undefined || note === (o.note ?? "")) return;
    try {
      await ecommerceApi.setOrderNote(o.id, note);
      notify.success("Note saved");
    } catch (e) {
      notify.error("Couldn't save the note.", { description: errorText(e) });
    }
  };
  return (
    <div className="flex flex-col gap-5">
      <DetailPanelHeader
        refText={o.ref}
        status={<OrderStatusChip status={o.status} />}
        tracker={closed ? undefined : steps}
        actions={actions}
      />
      {d.delayed ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-[12px] border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning"
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          Running {late ? `${late} min` : ""} late
          {o.delayNote ? ` · ${o.delayNote}` : ""}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <PhoneIcon className="size-4 text-ink-4" aria-hidden />
        <span className="font-medium">
          {o.channel === "phone" ? "Phone order" : `${o.channel} order`}
        </span>
        <PaymentChip order={o} />
        {d.invoice ? (
          <Link
            href={`/finance/invoices/${d.invoice.ref}`}
            className="text-brand-ink hover:underline"
          >
            Invoice {d.invoice.ref}
            {d.invoice.status === "paid" ? " · paid" : ""}
          </Link>
        ) : null}
        {o.status !== "draft" ? (
          <Link
            href={`/print/orders/${o.ref}`}
            target="_blank"
            className="ml-auto inline-flex items-center gap-1 text-ink-3 hover:text-ink"
          >
            <PrinterIcon className="size-4" aria-hidden />
            {d.invoice ? "Print invoice" : "Print receipt"}
          </Link>
        ) : null}
      </div>
      <div className="grid gap-4 rounded-[12px] border border-line p-4 sm:grid-cols-2">
        <div className="text-sm">
          <div className="mb-1 text-xs font-medium tracking-wide text-ink-4 uppercase">
            Bill to
          </div>
          {d.customer ? (
            <Link
              href={`/ecommerce/customers/${d.customer.slug}`}
              className="font-medium hover:underline"
            >
              {d.customer.name}
            </Link>
          ) : (
            <span className="font-medium">Walk-in customer</span>
          )}
          {d.customer?.contact.phone ? (
            <div className="text-ink-3 tabular-nums">
              {maskPhone(d.customer.contact.phone)}
            </div>
          ) : null}
          {d.stats ? (
            <div className="text-xs text-ink-4">
              {d.stats.orders} orders · {formatRWF(d.stats.spent, true)}
            </div>
          ) : null}
        </div>
        <div className="text-sm">
          <div className="mb-1 text-xs font-medium tracking-wide text-ink-4 uppercase">
            Deliver to
          </div>
          <div className="font-medium">
            {o.pickup ? "Pickup at the main store" : o.deliveryArea}
          </div>
          {o.address ? <div className="text-ink-3">{o.address}</div> : null}
          {o.slot ? <div className="text-xs text-ink-4">{o.slot}</div> : null}
          {!o.pickup ? (
            <a
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
              href={`https://maps.google.com/?q=${encodeURIComponent(`${o.address ?? ""} ${o.deliveryArea} Kigali`)}`}
              target="_blank"
              rel="noreferrer"
            >
              <MapPinIcon className="size-3" aria-hidden /> Map
            </a>
          ) : null}
        </div>
      </div>

      <section aria-label="Items">
        <h3 className="mb-2 text-xs font-medium tracking-wide text-ink-4 uppercase">
          Items
        </h3>
        <ul className="divide-y divide-line">
          {d.items.map((it) => (
            <li
              key={it.line.variantId}
              className="flex items-center gap-3 py-2.5"
            >
              <ProductThumb product={it.product} size="sm" />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/ecommerce/products/${encodeURIComponent(it.sku)}`}
                  className="block truncate text-sm font-medium hover:underline"
                >
                  {it.product.name}
                </Link>
                <div className="text-xs text-ink-4">
                  <span className="font-mono">{it.sku}</span>
                  {it.variantLabel ? ` · ${it.variantLabel}` : ""}
                </div>
              </div>
              <span className="text-sm text-ink-3 tabular-nums">
                {it.line.qty} × {formatRWF(it.line.unitPrice)}
              </span>
              <span className="w-24 text-right text-sm font-medium tabular-nums">
                {formatRWF(it.line.unitPrice * it.line.qty - it.line.discount)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <FormField
        label="Note (optional)"
        htmlFor={`note-${o.id}`}
        helper={`${(note ?? o.note ?? "").length}/200`}
      >
        <Textarea
          id={`note-${o.id}`}
          maxLength={200}
          rows={2}
          disabled={!canEdit}
          placeholder="Add a note about this order…"
          value={note ?? o.note ?? ""}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => void saveNote()}
        />
      </FormField>

      <div className="flex flex-col gap-1.5">
        <MoneyRow label="Subtotal" amount={sum.subtotal} />
        <MoneyRow
          label={`Delivery${o.pickup ? " (pickup)" : ` (${o.deliveryArea})`}`}
          amount={sum.delivery}
        />
        <MoneyRow
          label="Discount"
          amount={sum.discounts ? -sum.discounts : 0}
          signed={sum.discounts > 0}
        />
        <MoneyRow label="VAT included (18%)" amount={sum.vat} />
        <TotalRow label="Total" amount={sum.total} unit />
        {d.seesCost && d.cogs !== undefined ? (
          <p className="text-xs text-ink-4">
            Gross profit{" "}
            {formatRWF(sum.total - sum.vat - sum.delivery - d.cogs)} RWF
            {" · "}
            {formatPercent(
              (sum.total - sum.vat - sum.delivery - d.cogs) /
                Math.max(1, sum.total - sum.vat - sum.delivery),
            )}{" "}
            margin
          </p>
        ) : null}
        <p className="flex items-center gap-1.5 text-xs text-success">
          <ShieldCheckIcon className="size-3.5" aria-hidden />
          {o.reserved === false
            ? "Stock not reserved yet · taken when confirmed."
            : "Stock reserved"}
          {o.paymentStatus === "paid"
            ? ` · paid ${o.paidAt ? formatDate(o.paidAt, "time") : ""}${o.paymentRef ? ` · ref ${o.paymentRef}` : ""}`
            : " · payment posts to Finance on collection."}
        </p>
      </div>

      {!o.pickup ? (
        <div className="flex items-center gap-3 rounded-[12px] border border-line p-3">
          {o.riderName ? (
            <>
              <PersonAvatar name={o.riderName} />
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-medium">{o.riderName}</div>
                <div className="text-xs text-ink-4">
                  Rider{o.riderNote ? ` · ${o.riderNote}` : ""}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 text-sm text-ink-3">
              <TruckIcon className="mr-1 inline size-4" aria-hidden /> No rider
              yet
            </div>
          )}
          <div className="text-right text-sm">
            <div className="text-xs text-ink-4">ETA</div>
            <div className="text-lg font-semibold tabular-nums">
              {o.status === "delivered" ? "Done" : (o.eta ?? "–")}
            </div>
            {o.wasEta ? (
              <div className="text-xs text-ink-4">(was {o.wasEta})</div>
            ) : null}
          </div>
        </div>
      ) : null}

      {d.returns.length ? (
        <p className="text-sm text-ink-3">
          Returns:{" "}
          {d.returns.map((r) => (
            <Link
              key={r.id}
              href={`/ecommerce/returns/${r.ref}`}
              className="mr-2 font-mono text-brand hover:underline"
            >
              {r.ref}
            </Link>
          ))}
        </p>
      ) : null}
    </div>
  );
}

/** Phone / deep-link page for one order (S27). */
export function OrderPage({ orderRef }: { orderRef: string }) {
  const q = useQuery(() => ecommerceApi.getOrder(orderRef), [orderRef]);
  const canEdit = useCan("ecommerce", "edit", { department: "ecommerce" });
  const moves = useOrderMoves();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 max-md:pb-28">
      <Link
        href="/ecommerce/orders"
        className="text-sm text-ink-3 hover:underline"
      >
        ← Orders
      </Link>
      <h1 className="text-2xl font-semibold md:text-3xl">
        {q.data ? (
          (q.data.customer?.name ?? "Walk-in customer")
        ) : (
          <Skeleton className="h-8 w-64" />
        )}
      </h1>
      <Panel>
        <OrderBody orderRef={orderRef} moves={moves} />
      </Panel>
      {q.data ? (
        <div className="max-md:fixed max-md:inset-x-0 max-md:bottom-(--bottom-nav) max-md:z-30 max-md:border-t max-md:border-line max-md:bg-surface/95 max-md:px-4 max-md:py-3 max-md:backdrop-blur">
          <OrderActions v={q.data} moves={moves} canEdit={canEdit} />
        </div>
      ) : null}
      {moves.modals}
    </div>
  );
}

function RiderModal({
  v,
  onClose,
  dispatch,
}: {
  v: ShopOrderView;
  onClose: () => void;
  dispatch?: boolean;
}) {
  const [rider, setRider] = useState(v.order.riderName ?? "");
  const [eta, setEta] = useState(v.order.eta ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const submit = async () => {
    if (!rider) return setErr("Choose a rider.");
    if (!/^\d{2}:\d{2}$/.test(eta)) return setErr("Enter the ETA as HH:MM.");
    setBusy(true);
    try {
      const r = await ecommerceApi.assignRider(v.order.id, rider, eta);
      if (dispatch) await ecommerceApi.setOrderStatus(v.order.id, "dispatched");
      toastUndo(
        dispatch
          ? `${v.order.ref} dispatched with ${rider}`
          : `${rider} assigned to ${v.order.ref}`,
        () => ecommerceApi.restoreOrder(r.before),
      );
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={dispatch ? `Dispatch ${v.order.ref}` : "Assign rider"}
      description={`${v.customer?.name ?? "Walk-in"} · ${v.order.deliveryArea}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {dispatch ? "Assign & dispatch" : "Assign rider"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Rider" htmlFor="rider" required>
          <Select value={rider} onValueChange={setRider}>
            <SelectTrigger id="rider">
              <SelectValue placeholder="Choose a rider" />
            </SelectTrigger>
            <SelectContent>
              {RIDERS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="ETA"
          htmlFor="eta"
          required
          helper="Time the customer is told, e.g. 14:30"
          error={err}
        >
          <Input
            id="eta"
            type="time"
            value={eta}
            onChange={(e) => setEta(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  );
}

function DelayModal({ v, onClose }: { v: ShopOrderView; onClose: () => void }) {
  const [minutes, setMinutes] = useState("30");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string>();
  const submit = async () => {
    try {
      const r = await ecommerceApi.reportDelay(
        v.order.id,
        Number(minutes),
        note,
      );
      toastUndo(`New ETA ${r.eta} sent to the customer`, () =>
        ecommerceApi.restoreOrder(r.before),
      );
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Report a delay"
      description={`${v.order.ref} · ETA ${v.order.eta ?? "–"}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>Update ETA & notify</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Delay (minutes)"
          htmlFor="dl-min"
          required
          error={err}
        >
          <Input
            id="dl-min"
            inputMode="numeric"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))}
          />
        </FormField>
        <FormField
          label="Reason"
          htmlFor="dl-note"
          helper="Shown to staff; the customer gets the new time by SMS."
        >
          <Input
            id="dl-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Traffic at Sonatubes"
          />
        </FormField>
      </div>
    </Modal>
  );
}

function CancelModal({
  v,
  onClose,
}: {
  v: ShopOrderView;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const paid = v.order.paymentStatus === "paid";
  const submit = async () => {
    if (!reason.trim()) return setErr("Add the reason for cancelling.");
    setBusy(true);
    try {
      await ecommerceApi.cancelOrder(v.order.id, reason);
      notify.success(
        `${v.order.ref} cancelled`,
        paid ? "Stock released and the payment refunded." : "Stock released.",
      );
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Cancel ${v.order.ref}?`}
      description={
        paid
          ? `The reserved stock goes back on the shelf and ${formatRWF(v.total)} RWF is refunded to the customer.`
          : "The reserved stock goes back on the shelf."
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep order
          </Button>
          <Button
            variant="destructive"
            onClick={() => void submit()}
            disabled={busy}
          >
            <BanIcon /> Cancel order
          </Button>
        </>
      }
    >
      <FormField label="Reason" htmlFor="cx-reason" required error={err}>
        <Textarea
          id="cx-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Customer changed their mind"
        />
      </FormField>
    </Modal>
  );
}

/** Collect the order's money (MoMo push, cash, card, bank). `deliver` marks it delivered right after. */
export function CollectModal({
  v,
  onClose,
  deliver,
}: {
  v: ShopOrderView;
  onClose: () => void;
  deliver?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title={`Collect ${formatRWF(v.total)} RWF`}
      description={
        deliver
          ? `${v.order.ref} is cash on delivery. Collect the payment before marking it delivered.`
          : `${v.order.ref} · ${v.customer?.name ?? "Walk-in"}`
      }
    >
      <PaymentCollector
        amount={v.total}
        busy={busy}
        defaultPhone={v.customer?.contact.phone ?? ""}
        onCollected={async (p) => {
          setBusy(true);
          try {
            await ecommerceApi.collectPayment(v.order.id, {
              ...p,
              amount: v.total,
            });
            if (deliver)
              await ecommerceApi.setOrderStatus(v.order.id, "delivered");
            notify.success(
              deliver
                ? `${v.order.ref} paid and delivered`
                : `Payment received for ${v.order.ref}`,
              "Posted to Finance. The customer gets an SMS receipt.",
            );
            onClose();
          } catch (e) {
            notify.error("Couldn't record the payment.", {
              description: errorText(e),
            });
          } finally {
            setBusy(false);
          }
        }}
      />
    </Modal>
  );
}

/** Compact board card: ref, customer, total, payment, progress. */
function OrderBoardCard({ v }: { v: ShopOrderView }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <MonoRef value={v.order.ref} />
      <div className="truncate text-sm font-medium">
        {v.customer?.name ?? "Walk-in customer"}
      </div>
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="truncate text-ink-4">{v.order.deliveryArea}</span>
        <span className="font-semibold tabular-nums">{formatRWF(v.total)}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <PaymentChip order={v.order} />
        {v.delayed ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
            <AlertTriangleIcon className="size-3" aria-hidden /> +
            {delayMinutes(v.order)} min
          </span>
        ) : v.order.eta ? (
          <span className="text-xs text-ink-4 tabular-nums">
            ETA {v.order.eta}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** /print/orders/[ref]: the tax invoice for orders billed by invoice, else a sales receipt. */
export function PrintOrder({ orderRef }: { orderRef: string }) {
  const q = useQuery(() => ecommerceApi.getOrder(orderRef), [orderRef]);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load the order"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  const d = q.data;
  const o = d.order;
  return (
    <PrintLayout
      toolbar={
        <Button onClick={() => window.print()}>
          <PrinterIcon /> Print
        </Button>
      }
    >
      <div className="mx-auto max-w-3xl">
        {d.invoice ? (
          <InvoicePaper inv={d.invoice} />
        ) : (
          <PaperDocument className="flex flex-col gap-5 p-5 text-[12px] print:aspect-auto md:p-8">
            <header className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <Logo />
                <p className="mt-2 text-ink-4">
                  PEC Ltd · KG 7 Ave, Kigali · TIN 108 220 331
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-semibold">
                  {o.paymentStatus === "paid" ? "Sales receipt" : "Order summary"}
                </p>
                <p className="font-mono">{o.ref}</p>
                <p className="text-ink-4">
                  {formatDate(o.paidAt ?? o.placedAt, "long")}
                </p>
              </div>
            </header>
            <div>
              <p className="font-semibold">Customer</p>
              <p>{d.customer?.name ?? "Walk-in customer"}</p>
              {o.address ? <p className="text-ink-3">{o.address}</p> : null}
            </div>
            <table className="w-full border-collapse tabular-nums">
              <thead>
                <tr className="border-y border-line bg-sunken text-left">
                  <th className="p-1.5 font-medium">Item</th>
                  <th className="p-1.5 text-right font-medium">Qty</th>
                  <th className="p-1.5 text-right font-medium">Price</th>
                  <th className="p-1.5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((it) => (
                  <tr key={it.line.id} className="border-b border-divider">
                    <td className="p-1.5">
                      {it.product.name}
                      {it.variantLabel ? (
                        <span className="text-ink-4"> · {it.variantLabel}</span>
                      ) : null}
                    </td>
                    <td className="p-1.5 text-right">{it.line.qty}</td>
                    <td className="p-1.5 text-right">
                      {formatRWF(it.line.unitPrice)}
                    </td>
                    <td className="p-1.5 text-right">
                      {formatRWF(
                        it.line.unitPrice * it.line.qty - it.line.discount,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="ml-auto w-full max-w-64 tabular-nums">
              {o.discount ? (
                <div className="flex justify-between py-0.5">
                  <dt>Discount</dt>
                  <dd>−{formatRWF(o.discount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between py-0.5">
                <dt>Delivery</dt>
                <dd>{formatRWF(o.deliveryFee)}</dd>
              </div>
              <div className="flex justify-between py-0.5 text-ink-4">
                <dt>Incl. VAT 18%</dt>
                <dd>{formatRWF(d.vat)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold">
                <dt>Total</dt>
                <dd>{formatRWF(d.total, true)}</dd>
              </div>
            </dl>
            <p className="text-ink-4">
              {o.paymentStatus === "paid"
                ? `Paid${o.paymentRef ? ` · ref ${o.paymentRef}` : ""}. Thank you for shopping with PEC.`
                : o.paymentMethod === "cod"
                  ? "Cash on delivery — pay the rider on arrival."
                  : "Not paid yet."}
            </p>
          </PaperDocument>
        )}
      </div>
    </PrintLayout>
  );
}
