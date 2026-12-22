"use client";

import {
  ArrowLeftIcon,
  BellIcon,
  CloudCheckIcon,
  InfoIcon,
  LockIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
  Trash2Icon,
  TruckIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCan } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { ErrorState, NotFoundState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import {
  PaymentCollector,
  type CollectedPayment,
} from "@/components/sections/shared/payments";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { MoneyRow, TotalRow } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ecommerceApi, useQuery, type ApiError } from "@/data/api";
import type { DraftPatch, PlaceMode } from "@/data/api/ecommerce";
import {
  DELIVERY_ZONES,
  DISCOUNT_LIMIT,
  orderCogs,
  orderSummary,
  zoneOf,
} from "@/data/selectors/ecommerce";
import type { Order, OrderLine } from "@/domain/ecommerce";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatPercent, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProductThumb, StockChip } from "./parts";
import { QtyStepper } from "./stock";

/** /ecommerce/orders/new: makes a draft so the form autosaves to a real ref, then opens it. */
export function NewOrderStart() {
  const router = useRouter();
  const started = useRef(false);
  const [err, setErr] = useState<string>();
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    ecommerceApi.createDraftOrder().then(
      (o) => router.replace(`/ecommerce/orders/${o.ref}/edit`),
      (e: unknown) => setErr(errorText(e)),
    );
  }, [router]);
  return err ? (
    <ErrorState title="Couldn't start a new order" description={err} />
  ) : (
    <LinesSkeleton rows={8} />
  );
}

const SLOTS = ["Today 16–18", "Tomorrow AM", "Tomorrow PM"] as const;
const RIDERS = ["Fabrice Niyonzima", "Eric K.", "Jean Claude M.", "Didier H."];
const DISCOUNTS = [0, 0.05, 0.1, 0.15, 0.2];
type Mode = "pay-now" | "cod" | "invoice";

/** S28 new order (draft): customer, items, delivery, and a sticky summary that places it. */
export function OrderDraftForm({ orderRef }: { orderRef: string }) {
  const router = useRouter();
  const draft = useQuery(() => ecommerceApi.getDraft(orderRef), [orderRef]);
  const cat = useQuery(() => ecommerceApi.listSellable(), []);
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  const [o, setO] = useState<Order>();
  const [savedAt, setSavedAt] = useState<string>();
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<Mode>("pay-now");
  const [payment, setPayment] = useState<CollectedPayment>();
  const [push, setPush] = useState("idle");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [discard, setDiscard] = useState(false);
  const [newCustomer, setNewCustomer] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingPatch = useRef<DraftPatch>({});

  // Seed local state once from the stored draft.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time copy of the loaded draft into the form
    if (draft.data && !o) setO(draft.data.order);
  }, [draft.data, o]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const flush = async () => {
    clearTimeout(timer.current);
    const p = pendingPatch.current;
    pendingPatch.current = {};
    if (!Object.keys(p).length) return;
    const r = await ecommerceApi.saveDraft(orderRef, p);
    setSavedAt(r.savedAt);
  };
  const patch = (p: DraftPatch) => {
    setO((cur) => (cur ? { ...cur, ...p } : cur));
    pendingPatch.current = { ...pendingPatch.current, ...p };
    setPayment(undefined);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flush().catch((e: unknown) =>
        notify.error("Draft not saved.", { description: errorText(e) }),
      );
    }, 700);
  };

  const items = useMemo(() => cat.data?.items ?? [], [cat.data]);
  const byVariant = useMemo(
    () => new Map(items.map((i) => [i.variant.id, i])),
    [items],
  );
  const needle = search.trim().toLowerCase();
  const results = needle
    ? items
        .filter((i) =>
          `${i.product.name} ${i.variant.sku}`.toLowerCase().includes(needle),
        )
        .slice(0, 6)
    : [];

  if (draft.error && !draft.data)
    return (draft.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This draft doesn't exist."
        description="It may have been discarded or already placed."
        action={
          <Button asChild variant="outline">
            <Link href="/ecommerce/orders">Back to orders</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the draft"
        description={errorText(draft.error)}
        onRetry={draft.retry}
      />
    );
  if (draft.data && draft.data.order.status !== "draft")
    return (
      <ErrorState
        title={`${orderRef} was already placed`}
        action={
          <Button asChild>
            <Link href={`/ecommerce/orders?order=${orderRef}`}>
              Open the order
            </Link>
          </Button>
        }
      />
    );
  if (!o || !cat.data) return <LinesSkeleton rows={10} />;
  if (!canCreate)
    return <ErrorState title="You can view orders but not create them." />;

  const customers = cat.data.customers;
  const customer = customers.find((c) => c.customer.id === o.customerId);
  const sum = orderSummary(o);
  const zone = zoneOf(o.deliveryArea);
  const cogs = cat.data.seesCost
    ? orderCogs(
        {
          variants: items.map((i) => i.variant),
          products: items.map((i) => i.product),
        },
        o,
      )
    : undefined;
  const net = sum.total - sum.vat - sum.delivery;
  const bigDiscount = o.lines.some(
    (l) => l.discount > l.unitPrice * l.qty * DISCOUNT_LIMIT,
  );
  const lowLines = o.lines.filter((l) => {
    const a = byVariant.get(l.variantId)?.available ?? 0;
    return a - l.qty < 5;
  });

  const addItem = (variantId: string) => {
    const it = byVariant.get(variantId);
    if (!it) return;
    if (it.available <= 0)
      return notify.error(`${it.product.name} is out of stock.`);
    const existing = o.lines.find((l) => l.variantId === variantId);
    const lines: OrderLine[] = existing
      ? o.lines.map((l) =>
          l.variantId === variantId ? { ...l, qty: l.qty + 1 } : l,
        )
      : [
          ...o.lines,
          {
            id: `ol-${crypto.randomUUID().slice(0, 8)}`,
            variantId,
            qty: 1,
            unitPrice: it.product.price,
            discount: 0,
          },
        ];
    patch({ lines });
    setSearch("");
  };
  const setLine = (id: string, p: Partial<OrderLine>) =>
    patch({
      lines: o.lines.map((l) => {
        if (l.id !== id) return l;
        const next = { ...l, ...p };
        // Keep a percentage discount in step with the quantity.
        const pct =
          l.qty && l.unitPrice ? l.discount / (l.unitPrice * l.qty) : 0;
        if (p.qty !== undefined && p.discount === undefined)
          next.discount = Math.round(next.unitPrice * next.qty * pct);
        return next;
      }),
    });

  const validate = () => {
    const e: Record<string, string> = {};
    if (!o.customerId) e.customer = "Choose a customer.";
    if (!o.lines.length) e.items = "Add at least one item.";
    if (!o.pickup && !o.deliveryArea) e.zone = "Choose a delivery zone.";
    if (!o.pickup && !o.address?.trim())
      e.address = "Enter the delivery address.";
    if (bigDiscount && !o.discountReason?.trim())
      e.reason = "Discounts over 10% need a reason.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const place = async (m: PlaceMode) => {
    if (!validate()) return notify.error("Check the highlighted fields.");
    if (m === "pay-now" && !payment)
      return notify.error(
        "Collect the payment first, or choose Cash on delivery.",
      );
    setBusy(true);
    try {
      await flush();
      const r = await ecommerceApi.placeOrder(orderRef, m, payment);
      notify.success(
        r.order.status === "confirmed"
          ? `${orderRef} confirmed · ${formatRWF(r.total)} RWF`
          : `${orderRef} saved as pending`,
        r.discountApproval
          ? "The discount is over 10%, so the store manager confirms it."
          : r.invoiceRef
            ? `Invoice ${r.invoiceRef} issued; it's in Finance → Invoices until paid.`
            : o.smsConfirm !== false
            ? "The customer gets an SMS confirmation."
            : undefined,
      );
      router.push(`/ecommerce/orders?order=${orderRef}`);
    } catch (e) {
      notify.error("Couldn't place the order.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const confirmLabel =
    mode === "pay-now" && !payment
      ? "Collect payment first"
      : `Confirm order · ${formatRWF(sum.total)} RWF`;

  return (
    <div className="flex flex-col gap-5 max-lg:pb-24">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/ecommerce/orders"
            className="inline-flex items-center gap-1 text-sm text-ink-3 hover:underline"
          >
            <ArrowLeftIcon className="size-4" aria-hidden /> Back to orders
          </Link>
          <h1 className="mt-1 text-[28px] leading-tight font-semibold">
            New order
          </h1>
          <p className="text-sm text-ink-3">
            <span className="font-mono">{orderRef}</span> · Draft
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className="flex items-center gap-1.5 text-[13px] text-ink-3"
            aria-live="polite"
          >
            <CloudCheckIcon className="size-4 text-success" aria-hidden />
            {savedAt
              ? `Draft saved · ${formatDate(savedAt, "time")}`
              : "Draft · autosaves"}
          </span>
          <Button
            variant="outline"
            className="text-danger"
            onClick={() => setDiscard(true)}
          >
            <Trash2Icon /> Discard
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Customer">
            {customer ? (
              <div className="flex flex-wrap items-center gap-3">
                <PersonAvatar name={customer.customer.name} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{customer.customer.name}</div>
                  <div className="text-[13px] text-ink-3">
                    {customer.customer.contact.phone ?? "No phone"} ·{" "}
                    {customer.customer.address}
                  </div>
                </div>
                <Chip tone={customer.orders > 1 ? "success" : "info"}>
                  {customer.orders > 1
                    ? `Returning · ${customer.orders} orders`
                    : "New customer"}
                </Chip>
                {customer.customer.prefers ? (
                  <Chip tone="neutral">
                    Prefers{" "}
                    {customer.customer.prefers === "momo"
                      ? "MoMo"
                      : customer.customer.prefers}
                  </Chip>
                ) : null}
                <Button
                  variant="link"
                  onClick={() => patch({ customerId: "" })}
                >
                  Change
                </Button>
              </div>
            ) : (
              <FormField
                label="Customer"
                htmlFor="cust"
                required
                error={errors.customer}
              >
                <Combobox
                  id="cust"
                  value=""
                  placeholder="Search name or phone"
                  options={customers.map((c) => ({
                    value: c.customer.id,
                    label: c.customer.name,
                    hint: `${c.customer.contact.phone ?? ""} · ${c.orders} orders`,
                  }))}
                  onChange={(id) => {
                    const c = customers.find(
                      (x) => x.customer.id === id,
                    )?.customer;
                    const area = c?.address.split(",")[0] ?? "";
                    patch({
                      customerId: id,
                      ...(!o.deliveryArea &&
                        zoneOf(area) && {
                          deliveryArea: area,
                          deliveryFee: zoneOf(area)!.fee,
                        }),
                      ...(!o.address && c && { address: c.address }),
                      ...(c?.prefers === "cash" && {
                        paymentMethod: "cod" as const,
                      }),
                    });
                  }}
                  onCreate={(name) => setNewCustomer(name)}
                />
              </FormField>
            )}
          </Panel>

          <Panel title="Items">
            <div className="relative">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-4"
                aria-hidden
              />
              <Input
                aria-label="Search products to add"
                placeholder="Search product or SKU"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) {
                    e.preventDefault();
                    addItem(results[0].variant.id);
                  }
                  if (e.key === "Escape") setSearch("");
                }}
              />
              {results.length ? (
                <ul
                  role="listbox"
                  className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-[12px] border border-line bg-surface shadow-dialog"
                >
                  {results.map((r, i) => (
                    <li
                      key={r.variant.id}
                      role="option"
                      aria-selected={i === 0}
                    >
                      <button
                        type="button"
                        disabled={r.available <= 0}
                        onClick={() => addItem(r.variant.id)}
                        className={cn(
                          "flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-subtle disabled:opacity-60",
                          i === 0 && "bg-subtle",
                        )}
                      >
                        <ProductThumb product={r.product} size="xs" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {r.product.name}
                          </span>
                          <span className="block font-mono text-xs text-ink-4">
                            {r.variant.sku}
                          </span>
                        </span>
                        <span className="text-sm tabular-nums">
                          {formatRWF(r.product.price)}
                        </span>
                        <StockChip
                          available={r.available}
                          reorderAt={r.product.lowStockAt}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            {errors.items ? (
              <p className="mt-2 text-[13px] text-danger">{errors.items}</p>
            ) : null}
            {o.lines.length ? (
              <ul className="mt-3 divide-y divide-line">
                {o.lines.map((l) => {
                  const it = byVariant.get(l.variantId);
                  const pct =
                    l.unitPrice * l.qty
                      ? l.discount / (l.unitPrice * l.qty)
                      : 0;
                  return (
                    <li
                      key={l.id}
                      className="flex flex-wrap items-center gap-3 py-3"
                    >
                      {it ? (
                        <ProductThumb product={it.product} size="sm" />
                      ) : null}
                      <div className="min-w-40 flex-1">
                        <div className="text-sm font-medium">
                          {it?.product.name}
                        </div>
                        <div className="text-xs text-ink-4">
                          <span className="font-mono">{it?.variant.sku}</span> ·{" "}
                          {it?.available ?? 0} in stock ·{" "}
                          {formatRWF(l.unitPrice)}
                        </div>
                      </div>
                      <QtyStepper
                        value={l.qty}
                        min={1}
                        max={it?.available}
                        size="sm"
                        label={`Quantity of ${it?.product.name}`}
                        onChange={(n) => setLine(l.id, { qty: n })}
                      />
                      <Select
                        value={String(
                          DISCOUNTS.find((d) => Math.abs(d - pct) < 0.001) ?? 0,
                        )}
                        onValueChange={(v) =>
                          setLine(l.id, {
                            discount: Math.round(
                              l.unitPrice * l.qty * Number(v),
                            ),
                          })
                        }
                      >
                        <SelectTrigger
                          className="h-8 w-24"
                          aria-label="Line discount"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {DISCOUNTS.map((d) => (
                            <SelectItem key={d} value={String(d)}>
                              {d ? `−${d * 100}%` : "None"}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span className="w-20 text-right text-sm font-semibold tabular-nums">
                        {formatRWF(l.unitPrice * l.qty - l.discount)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${it?.product.name}`}
                        onClick={() =>
                          patch({ lines: o.lines.filter((x) => x.id !== l.id) })
                        }
                      >
                        <XIcon />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 rounded-[12px] border border-dashed border-line px-4 py-6 text-center text-sm text-ink-4">
                Search above to add products. Enter adds the first match.
              </p>
            )}
            {lowLines.length && o.reserved !== false ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 text-xs text-warning">
                <InfoIcon className="size-3.5" aria-hidden />
                Low stock on {lowLines.length} item
                {lowLines.length > 1 ? "s" : ""}: reserve it by confirming the
                order.
              </p>
            ) : null}
            {bigDiscount ? (
              <FormField
                className="mt-3"
                label="Reason for the discount"
                htmlFor="dreason"
                required
                error={errors.reason}
                helper="Over 10%: the store manager confirms the order."
              >
                <Input
                  id="dreason"
                  value={o.discountReason ?? ""}
                  onChange={(e) => patch({ discountReason: e.target.value })}
                  placeholder="Loyal customer, bulk order…"
                />
              </FormField>
            ) : null}
          </Panel>

          <Panel title="Delivery">
            <SegmentedControl
              aria-label="Delivery or pickup"
              value={o.pickup ? "pickup" : "delivery"}
              onChange={(v) =>
                patch({
                  pickup: v === "pickup",
                  deliveryFee: v === "pickup" ? 0 : (zone?.fee ?? 2_000),
                })
              }
              segments={[
                {
                  value: "delivery",
                  label: (
                    <>
                      <TruckIcon className="size-4" /> Delivery
                    </>
                  ),
                },
                {
                  value: "pickup",
                  label: (
                    <>
                      <StoreIcon className="size-4" /> Pickup at shop
                    </>
                  ),
                },
              ]}
            />
            {o.pickup ? (
              <p className="mt-3 text-sm text-ink-3">
                Customer collects at the main store. No delivery fee.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Zone"
                  htmlFor="zone"
                  required
                  error={errors.zone}
                  helper={
                    zone ? `${formatRWF(zone.fee)} RWF · same day` : undefined
                  }
                >
                  <Select
                    value={o.deliveryArea || undefined}
                    onValueChange={(a) =>
                      patch({
                        deliveryArea: a,
                        deliveryFee: zoneOf(a)?.fee ?? 2_000,
                      })
                    }
                  >
                    <SelectTrigger id="zone">
                      <SelectValue placeholder="Choose area" />
                    </SelectTrigger>
                    <SelectContent>
                      {DELIVERY_ZONES.flatMap((z) =>
                        z.areas.map((a) => (
                          <SelectItem key={a} value={a}>
                            {a} (Zone {z.zone})
                          </SelectItem>
                        )),
                      )}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField
                  label="Address"
                  htmlFor="addr"
                  required
                  error={errors.address}
                >
                  <Input
                    id="addr"
                    value={o.address ?? ""}
                    onChange={(e) => patch({ address: e.target.value })}
                    placeholder="KG 9 Ave, house 21, blue gate"
                  />
                </FormField>
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 text-sm font-medium">
                    Preferred time
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {SLOTS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={o.slot === s}
                        onClick={() => patch({ slot: s })}
                        className={cn(
                          "h-9 rounded-control border px-3 text-[13px]",
                          o.slot === s
                            ? "border-brand bg-brand-tint font-medium text-brand-ink"
                            : "border-line hover:bg-subtle",
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <FormField label="Rider" htmlFor="rider">
                  <Select
                    value={o.riderName ?? "later"}
                    onValueChange={(r) =>
                      patch({ riderName: r === "later" ? undefined : r })
                    }
                  >
                    <SelectTrigger id="rider">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="later">Assign later</SelectItem>
                      {RIDERS.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField
                  className="sm:col-span-2"
                  label="Note for rider"
                  htmlFor="rnote"
                >
                  <Input
                    id="rnote"
                    value={o.riderNote ?? ""}
                    onChange={(e) => patch({ riderNote: e.target.value })}
                    placeholder="Call on arrival"
                  />
                </FormField>
              </div>
            )}
          </Panel>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Panel title="Order summary">
            <div className="flex flex-col gap-1.5">
              <MoneyRow label={`Items (${sum.units})`} amount={sum.subtotal} />
              <MoneyRow
                label="Discount"
                amount={sum.discounts ? -sum.discounts : 0}
                signed={sum.discounts > 0}
              />
              <MoneyRow
                label={
                  o.pickup
                    ? "Pickup"
                    : `Delivery${zone ? ` · Zone ${zone.zone}` : ""}`
                }
                amount={sum.delivery}
              />
              <MoneyRow label="VAT (included)" amount={sum.vat} />
              <TotalRow label="Total" amount={sum.total} unit />
              {cogs !== undefined && o.lines.length ? (
                <p className="flex items-center gap-1 text-xs text-ink-4">
                  <InfoIcon className="size-3.5" aria-hidden /> Est. gross
                  profit {formatRWF(net - cogs)} RWF ·{" "}
                  {formatPercent((net - cogs) / Math.max(1, net))}
                </p>
              ) : null}
            </div>
            <div className="mt-4 flex flex-col gap-4">
              <SegmentedControl
                aria-label="When the customer pays"
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setPayment(undefined);
                }}
                segments={[
                  { value: "pay-now", label: "Pay now" },
                  { value: "cod", label: "Cash on delivery" },
                  { value: "invoice", label: "Invoice later" },
                ]}
              />
              {mode === "pay-now" ? (
                payment ? (
                  <p
                    role="status"
                    className="rounded-[12px] bg-success-tint px-3 py-2 text-sm text-success"
                  >
                    Paid · {payment.method === "momo" ? "MoMo" : payment.method}{" "}
                    · ref {payment.reference}
                  </p>
                ) : (
                  <PaymentCollector
                    key={sum.total}
                    amount={sum.total}
                    defaultPhone={customer?.customer.contact.phone ?? ""}
                    methods={["momo", "airtel", "cash", "card", "bank"]}
                    onPushChange={setPush}
                    onCollected={setPayment}
                  />
                )
              ) : (
                <p className="text-[13px] text-ink-3">
                  {mode === "cod"
                    ? "The rider collects the money. The order can only be marked delivered once it's paid."
                    : "Business customer pays from an invoice. Delivery isn't blocked."}
                </p>
              )}
              <label className="flex items-center gap-3 text-sm">
                <BellIcon className="size-4 text-ink-4" aria-hidden />
                <span className="flex-1">
                  SMS order confirmation to customer
                </span>
                <Switch
                  checked={o.smsConfirm !== false}
                  onCheckedChange={(v) => patch({ smsConfirm: v })}
                />
              </label>
              <label className="flex items-center gap-3 text-sm">
                <LockIcon className="size-4 text-ink-4" aria-hidden />
                <span className="flex-1">
                  Reserve stock now
                  <span className="block text-xs text-ink-4">
                    Required for low-stock items
                  </span>
                </span>
                <Switch
                  checked={o.reserved !== false}
                  onCheckedChange={(v) => patch({ reserved: v })}
                />
              </label>
              <div className="flex flex-col gap-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-(--bottom-nav) max-lg:z-30 max-lg:border-t max-lg:border-line max-lg:bg-surface/95 max-lg:px-4 max-lg:py-3 max-lg:backdrop-blur">
                <Button
                  size="lg"
                  disabled={
                    busy ||
                    push === "waiting" ||
                    !o.lines.length ||
                    (mode === "pay-now" && !payment)
                  }
                  onClick={() => void place(mode)}
                >
                  {push === "waiting"
                    ? "Waiting for the customer…"
                    : confirmLabel}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  disabled={busy || push === "waiting"}
                  onClick={() => void place("pending")}
                  className="max-lg:hidden"
                >
                  Save as pending
                </Button>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-ink-4">
                <LockIcon className="size-3" aria-hidden /> Prices from the
                catalogue · changes need manager approval
              </p>
            </div>
          </Panel>
        </aside>
      </div>

      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Discard this draft?"
        description={`${orderRef} and its ${o.lines.length} item(s) are deleted. Nothing was charged.`}
        confirmLabel="Discard draft"
        danger
        onConfirm={async () => {
          try {
            clearTimeout(timer.current);
            await ecommerceApi.discardDraft(orderRef);
            notify.success(`${orderRef} discarded`);
            router.push("/ecommerce/orders");
          } catch (e) {
            notify.error("Couldn't discard the draft.", {
              description: errorText(e),
            });
          }
        }}
      />
      {newCustomer !== undefined ? (
        <NewCustomerModal
          name={newCustomer}
          onClose={() => setNewCustomer(undefined)}
          onCreated={(id) => {
            setNewCustomer(undefined);
            patch({ customerId: id });
            cat.retry();
          }}
        />
      ) : null}
    </div>
  );
}

function NewCustomerModal({
  name: initial,
  onClose,
  onCreated,
}: {
  name: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState(initial);
  const [phone, setPhone] = useState("");
  const [area, setArea] = useState("");
  const [err, setErr] = useState<string>();
  const submit = async () => {
    try {
      const c = await ecommerceApi.createCustomer({ name, phone, area });
      notify.success(`${c.name} added`);
      onCreated(c.id);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="New customer"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>
            <PlusIcon /> Add customer
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Name" htmlFor="nc-name" required error={err}>
          <Input
            id="nc-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField
          label="Phone"
          htmlFor="nc-phone"
          helper="Used for the MoMo request and SMS"
        >
          <Input
            id="nc-phone"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="078 845 1206"
          />
        </FormField>
        <FormField label="Area" htmlFor="nc-area">
          <Input
            id="nc-area"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Kimihurura"
          />
        </FormField>
      </div>
    </Modal>
  );
}
