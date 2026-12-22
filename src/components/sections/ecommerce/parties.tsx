"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  PlusIcon,
  ShoppingCartIcon,
  TruckIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { DetailGrid, KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { EntityHeader } from "@/components/blocks/entity-header";
import { Modal } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { PartyCell, KeyValueRow } from "@/components/ui/rows";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { ecommerceApi, useQuery, type ApiError } from "@/data/api";
import type { PoView, ShopOrderView } from "@/data/selectors/ecommerce";
import { errorText, notify } from "@/lib/feedback";
import { formatCompactRWF, formatDate, formatRWF } from "@/lib/format";
import { parseAsString, useQueryStates } from "@/lib/url-state";
import { OrderMobileCard } from "./overview";
import {
  maskPhone,
  OrderStatusChip,
  PaymentChip,
  PoStatusChip,
  ProductCell,
  ReturnStatusChip,
  StockChip,
} from "./parts";

type CRow = Awaited<ReturnType<typeof ecommerceApi.listCustomers>>[number];
type SRow = Awaited<ReturnType<typeof ecommerceApi.listSuppliers>>[number];
const ccol = createColumnHelper<typeof dataTableFeatures, CRow>();
const scol = createColumnHelper<typeof dataTableFeatures, SRow>();
const ocol = createColumnHelper<typeof dataTableFeatures, ShopOrderView>();
const pcol = createColumnHelper<typeof dataTableFeatures, PoView>();
const SPEC = {
  q: { ...parseAsString, default: "" },
  new: { ...parseAsString, default: "" },
};

/** Customers list (no design: ListPage like S27/S29). */
export function CustomersList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => ecommerceApi.listCustomers(), []);
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  const all = useMemo(
    () => [...(data.data ?? [])].sort((a, b) => b.stats.spent - a.stats.spent),
    [data.data],
  );
  const n = q.q.trim().toLowerCase();
  const rows = all.filter(
    (r) =>
      !n ||
      [
        r.customer.name,
        r.customer.contact.phone ?? "",
        r.customer.address,
      ].some((x) => x.toLowerCase().includes(n)),
  );
  const columns = useMemo(
    () =>
      ccol.columns([
        ccol.accessor((r) => r.customer.name, {
          id: "name",
          header: "Customer",
          cell: (c) => (
            <span className="block min-w-48">
              <PartyCell
                name={c.getValue()}
                meta={
                  c.row.original.customer.kind === "company"
                    ? "Business"
                    : c.row.original.customer.address
                }
              />
            </span>
          ),
        }),
        ccol.accessor((r) => r.customer.contact.phone ?? "", {
          id: "phone",
          header: "Phone",
          cell: (c) => (
            <span className="tabular-nums">
              {c.getValue() ? maskPhone(c.getValue()) : "–"}
            </span>
          ),
          meta: { hideBelow: "md" },
        }),
        ccol.accessor((r) => r.stats.orders, {
          id: "orders",
          header: "Orders",
          meta: { numeric: true },
        }),
        ccol.accessor((r) => r.stats.spent, {
          id: "spent",
          header: "Spent",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true },
        }),
        ccol.accessor((r) => r.stats.unpaid, {
          id: "unpaid",
          header: "Unpaid",
          cell: (c) =>
            c.getValue() ? (
              <span className="font-medium text-warning tabular-nums">
                {formatRWF(c.getValue())}
              </span>
            ) : (
              <span className="text-ink-4">–</span>
            ),
          meta: { numeric: true, hideBelow: "lg" },
        }),
        ccol.accessor((r) => r.stats.lastOrder ?? "", {
          id: "last",
          header: "Last order",
          cell: (c) => (c.getValue() ? formatDate(c.getValue(), "short") : "–"),
          meta: { hideBelow: "lg" },
        }),
      ]),
    [],
  );
  return (
    <ListPage
      title="Customers"
      count={data.data ? all.length : undefined}
      description={
        data.data
          ? `${all.filter((r) => r.stats.orders > 1).length} returning · ${formatCompactRWF(all.reduce((s, r) => s + r.stats.spent, 0))} RWF lifetime sales`
          : "People and businesses who buy from the shop"
      }
      error={data.error && !data.data ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <ExportMenu
            title="Customers"
            module="ecommerce"
            noun="customers"
            rows={rows}
            columns={[
              { header: "Name", value: (r) => r.customer.name },
              { header: "Phone", value: (r) => r.customer.contact.phone ?? "" },
              { header: "Area", value: (r) => r.customer.address },
              { header: "Orders", value: (r) => r.stats.orders },
              { header: "Spent", value: (r) => r.stats.spent },
            ]}
          />
          {canCreate ? (
            <Button onClick={() => setQ({ new: "1" })}>
              <PlusIcon /> New customer
            </Button>
          ) : null}
        </>
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Name, phone or area",
          }}
          resultCount={data.data ? rows.length : undefined}
          noun="customers"
        />
      }
      panel={
        q.new ? (
          <CustomerModal
            onClose={() => setQ({ new: "" })}
            onCreated={(slug) => router.push(`/ecommerce/customers/${slug}`)}
          />
        ) : null
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(r) => r.customer.id}
        loading={data.loading && !data.data}
        onRowClick={(r) =>
          router.push(`/ecommerce/customers/${r.customer.slug}`)
        }
        pageSize={20}
        caption="Customers"
        mobileCard={(r) => (
          <div className="flex items-center justify-between gap-2">
            <PartyCell
              name={r.customer.name}
              meta={`${r.stats.orders} orders · ${r.customer.address}`}
            />
            <span className="font-semibold tabular-nums">
              {formatCompactRWF(r.stats.spent)}
            </span>
          </div>
        )}
        empty={
          all.length ? (
            <NoResultsState
              icon={<UsersIcon />}
              title="No customers match this search"
              description="Try another name or phone number."
              onClear={() => setQ({ q: null })}
            />
          ) : (
            <EmptyState
              icon={<UsersIcon />}
              title="No customers yet"
              description="Customers are added from the order form or here."
            />
          )
        }
      />
    </ListPage>
  );
}

function CustomerModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (slug: string) => void;
}) {
  const [f, setF] = useState({ name: "", phone: "", area: "", tin: "" });
  const [err, setErr] = useState<string>();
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
          <Button
            onClick={async () => {
              try {
                const c = await ecommerceApi.createCustomer({
                  name: f.name,
                  phone: f.phone,
                  area: f.area,
                  tin: f.tin || undefined,
                });
                notify.success(`${c.name} added`);
                onCreated(c.slug);
              } catch (e) {
                setErr(errorText(e));
              }
            }}
          >
            Add customer
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Name" htmlFor="cu-n" required error={err}>
          <Input
            id="cu-n"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </FormField>
        <FormField label="Phone" htmlFor="cu-p">
          <Input
            id="cu-p"
            inputMode="tel"
            value={f.phone}
            onChange={(e) => setF({ ...f, phone: e.target.value })}
            placeholder="078 845 1206"
          />
        </FormField>
        <FormField label="Area" htmlFor="cu-a">
          <Input
            id="cu-a"
            value={f.area}
            onChange={(e) => setF({ ...f, area: e.target.value })}
            placeholder="Kimihurura"
          />
        </FormField>
        <FormField label="TIN (businesses)" htmlFor="cu-t">
          <Input
            id="cu-t"
            inputMode="numeric"
            value={f.tin}
            onChange={(e) => setF({ ...f, tin: e.target.value })}
          />
        </FormField>
      </div>
    </Modal>
  );
}

const orderColumns = ocol.columns([
  ocol.accessor((v) => v.order.ref, {
    id: "ref",
    header: "Order",
    cell: (c) => <MonoRef value={c.getValue()} />,
  }),
  ocol.accessor((v) => v.order.placedAt, {
    id: "date",
    header: "Date",
    cell: (c) => formatDate(c.getValue(), "short"),
  }),
  ocol.accessor((v) => v.total, {
    id: "total",
    header: "Total",
    cell: (c) => (
      <span className="tabular-nums">{formatRWF(c.getValue())}</span>
    ),
    meta: { numeric: true },
  }),
  ocol.accessor((v) => v.order.paymentStatus, {
    id: "pay",
    header: "Payment",
    cell: (c) => <PaymentChip order={c.row.original.order} />,
    meta: { hideBelow: "md" },
  }),
  ocol.accessor((v) => v.order.status, {
    id: "status",
    header: "Status",
    cell: (c) => <OrderStatusChip status={c.getValue()} />,
  }),
]);

/** Customer detail: contact, lifetime stats, orders and returns. */
export function CustomerDetail({ slug }: { slug: string }) {
  const router = useRouter();
  const q = useQuery(() => ecommerceApi.getCustomer(slug), [slug]);
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This customer doesn't exist."
        action={
          <Button asChild variant="outline">
            <Link href="/ecommerce/customers">Back to customers</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the customer"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={10} />;
  const { customer: c, stats: s, orders, returns } = q.data;
  return (
    <DetailPage
      header={
        <EntityHeader
          name={c.name}
          title={c.name}
          subtitle={`${c.kind === "company" ? "Business" : "Customer"} · ${c.address}`}
          chips={
            s.orders > 1 ? (
              <Chip tone="success">Returning · {s.orders} orders</Chip>
            ) : (
              <Chip tone="info">New</Chip>
            )
          }
          actions={
            canCreate ? (
              <Button asChild>
                <Link href="/ecommerce/orders/new">
                  <PlusIcon /> New order
                </Link>
              </Button>
            ) : undefined
          }
        />
      }
      aside={
        <Panel title="Contact">
          <DetailGrid>
            <KeyValueRow label="Phone">
              {c.contact.phone ? maskPhone(c.contact.phone) : "–"}
            </KeyValueRow>
            <KeyValueRow label="Email">
              <span className="break-all">{c.contact.email ?? "–"}</span>
            </KeyValueRow>
            <KeyValueRow label="Address">{c.address}</KeyValueRow>
            {c.tin ? <KeyValueRow label="TIN">{c.tin}</KeyValueRow> : null}
            <KeyValueRow label="Prefers">
              {c.prefers ? c.prefers.toUpperCase() : "–"}
            </KeyValueRow>
            <KeyValueRow label="Customer since">
              {formatDate(c.createdAt, "medium")}
            </KeyValueRow>
          </DetailGrid>
        </Panel>
      }
    >
      <KpiRow>
        <KpiCard
          label="Orders"
          icon={<ShoppingCartIcon />}
          value={s.orders}
          sub={s.open ? `${s.open} open` : undefined}
        />
        <KpiCard
          label="Spent"
          icon={<WalletIcon />}
          value={formatCompactRWF(s.spent)}
          unit="RWF"
        />
        <KpiCard
          label="Unpaid"
          icon={<WalletIcon />}
          value={formatCompactRWF(s.unpaid)}
          unit="RWF"
        />
        <KpiCard label="Returns" icon={<TruckIcon />} value={s.returns} />
      </KpiRow>
      <Panel title="Orders">
        <DataTable
          data={orders}
          columns={orderColumns}
          getRowId={(v) => v.order.id}
          onRowClick={(v) =>
            router.push(`/ecommerce/orders?order=${v.order.ref}`)
          }
          pageSize={10}
          caption="Customer orders"
          mobileCard={(v) => <OrderMobileCard v={v} />}
          empty={
            <EmptyState icon={<ShoppingCartIcon />} title="No orders yet" />
          }
        />
      </Panel>
      {returns.length ? (
        <Panel title="Returns">
          <ul className="divide-y divide-line">
            {returns.map((r) => (
              <li key={r.ret.id}>
                <Link
                  href={`/ecommerce/returns?ret=${r.ret.ref}`}
                  className="flex items-center justify-between gap-2 py-2.5 text-sm hover:underline"
                >
                  <MonoRef value={r.ret.ref} />
                  <span className="tabular-nums">{formatRWF(r.value)}</span>
                  <ReturnStatusChip status={r.ret.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </DetailPage>
  );
}

/** Suppliers list (no design: ListPage like S31). */
export function SuppliersList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => ecommerceApi.listSuppliers(), []);
  const all = useMemo(
    () =>
      [...(data.data ?? [])].sort((a, b) =>
        a.supplier.name.localeCompare(b.supplier.name),
      ),
    [data.data],
  );
  const n = q.q.trim().toLowerCase();
  const rows = all.filter(
    (r) => !n || r.supplier.name.toLowerCase().includes(n),
  );
  const columns = useMemo(
    () =>
      scol.columns([
        scol.accessor((r) => r.supplier.name, {
          id: "name",
          header: "Supplier",
          cell: (c) => (
            <span className="block min-w-48">
              <PartyCell
                name={c.getValue()}
                meta={`TIN ${c.row.original.supplier.tin}`}
              />
            </span>
          ),
        }),
        scol.accessor((r) => r.stats.products, {
          id: "products",
          header: "Products",
          meta: { numeric: true },
        }),
        scol.accessor((r) => r.stats.open, {
          id: "open",
          header: "Open POs",
          meta: { numeric: true },
        }),
        scol.accessor((r) => r.stats.openValue, {
          id: "onorder",
          header: "On order",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true, hideBelow: "md" },
        }),
        scol.accessor((r) => r.stats.owed, {
          id: "owed",
          header: "We owe",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true, hideBelow: "lg" },
        }),
        scol.accessor((r) => r.supplier.paymentTermsDays, {
          id: "terms",
          header: "Terms",
          cell: (c) => (c.getValue() ? `${c.getValue()} days` : "On receipt"),
          meta: { hideBelow: "lg" },
        }),
        scol.accessor((r) => r.supplier.leadTimeDays ?? 0, {
          id: "lead",
          header: "Lead time",
          cell: (c) => (c.getValue() ? `${c.getValue()} days` : "–"),
          meta: { hideBelow: "xl" },
        }),
      ]),
    [],
  );
  return (
    <ListPage
      title="Suppliers"
      count={data.data ? all.length : undefined}
      description={
        data.data
          ? `${all.reduce((s, r) => s + r.stats.open, 0)} open purchase orders · ${formatCompactRWF(all.reduce((s, r) => s + r.stats.owed, 0))} RWF owed`
          : "Who we buy stock from"
      }
      error={data.error && !data.data ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <ExportMenu
            title="Suppliers"
            module="ecommerce"
            noun="suppliers"
            rows={rows}
            columns={[
              { header: "Name", value: (r) => r.supplier.name },
              { header: "TIN", value: (r) => r.supplier.tin },
              { header: "Products", value: (r) => r.stats.products },
              { header: "Owed", value: (r) => r.stats.owed },
            ]}
          />
          <Button asChild>
            <Link href="/ecommerce/purchases/new">
              <PlusIcon /> New purchase order
            </Link>
          </Button>
        </>
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Supplier name",
          }}
          resultCount={data.data ? rows.length : undefined}
          noun="suppliers"
        />
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(r) => r.supplier.id}
        loading={data.loading && !data.data}
        onRowClick={(r) =>
          router.push(`/ecommerce/suppliers/${r.supplier.slug}`)
        }
        pageSize={20}
        caption="Suppliers"
        mobileCard={(r) => (
          <div className="flex items-center justify-between gap-2">
            <PartyCell
              name={r.supplier.name}
              meta={
                <span className="font-sans">
                  {r.stats.products} product{r.stats.products === 1 ? "" : "s"}{" "}
                  · {r.stats.open} open PO{r.stats.open === 1 ? "" : "s"}
                </span>
              }
            />
            {r.stats.owed ? (
              <span className="text-right text-sm tabular-nums">
                {formatCompactRWF(r.stats.owed)}
                <span className="block text-xs text-ink-4">owed</span>
              </span>
            ) : null}
          </div>
        )}
        empty={
          <NoResultsState
            icon={<TruckIcon />}
            title="No suppliers match this search"
            onClear={() => setQ({ q: null })}
          />
        }
      />
    </ListPage>
  );
}

const poColumns = pcol.columns([
  pcol.accessor((v) => v.po.ref, {
    id: "ref",
    header: "PO",
    cell: (c) => <MonoRef value={c.getValue()} />,
  }),
  pcol.accessor((v) => v.po.orderedAt, {
    id: "date",
    header: "Ordered",
    cell: (c) => formatDate(c.getValue(), "short"),
  }),
  pcol.accessor((v) => v.total, {
    id: "total",
    header: "Total",
    cell: (c) => (
      <span className="tabular-nums">{formatRWF(c.getValue())}</span>
    ),
    meta: { numeric: true },
  }),
  pcol.accessor((v) => v.po.status, {
    id: "status",
    header: "Status",
    cell: (c) => <PoStatusChip status={c.getValue()} />,
  }),
]);

/** Supplier detail: terms, products with stock, purchase orders and bills. */
export function SupplierDetail({ slug }: { slug: string }) {
  const router = useRouter();
  const q = useQuery(() => ecommerceApi.getSupplier(slug), [slug]);
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This supplier doesn't exist."
        action={
          <Button asChild variant="outline">
            <Link href="/ecommerce/suppliers">Back to suppliers</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the supplier"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={10} />;
  const { supplier: s, stats, products, orders, bills } = q.data;
  return (
    <DetailPage
      header={
        <EntityHeader
          name={s.name}
          title={s.name}
          subtitle={`TIN ${s.tin} · ${s.paymentTermsDays ? `${s.paymentTermsDays}-day terms` : "pays on receipt"}`}
          actions={
            <Button asChild>
              <Link href="/ecommerce/purchases/new">
                <PlusIcon /> New purchase order
              </Link>
            </Button>
          }
        />
      }
      aside={
        <Panel title="Contact & terms">
          <DetailGrid>
            <KeyValueRow label="Phone">
              {s.contact.phone ? maskPhone(s.contact.phone) : "–"}
            </KeyValueRow>
            <KeyValueRow label="Email">{s.contact.email ?? "–"}</KeyValueRow>
            <KeyValueRow label="Payment terms">
              {s.paymentTermsDays ? `${s.paymentTermsDays} days` : "On receipt"}
            </KeyValueRow>
            <KeyValueRow label="Lead time">
              {s.leadTimeDays ? `${s.leadTimeDays} days` : "–"}
            </KeyValueRow>
            <KeyValueRow label="We owe">
              {formatRWF(stats.owed)} RWF
            </KeyValueRow>
          </DetailGrid>
        </Panel>
      }
    >
      <KpiRow>
        <KpiCard
          label="Products"
          icon={<ShoppingCartIcon />}
          value={stats.products}
        />
        <KpiCard
          label="Open POs"
          icon={<TruckIcon />}
          value={stats.open}
          sub={`${formatCompactRWF(stats.openValue)} RWF on order`}
        />
        <KpiCard
          label="Billed (all time)"
          icon={<WalletIcon />}
          value={formatCompactRWF(stats.spent)}
          unit="RWF"
        />
      </KpiRow>
      <Panel title="Products">
        <ul className="divide-y divide-line">
          {products.map((p) => (
            <li key={p.product.id}>
              <Link
                href={`/ecommerce/products?product=${encodeURIComponent(p.product.sku)}`}
                className="flex items-center justify-between gap-2 py-2.5 hover:bg-subtle"
              >
                <ProductCell product={p.product} sku={p.product.sku} />
                <StockChip
                  available={p.available}
                  reorderAt={p.product.lowStockAt}
                />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Purchase orders">
        <DataTable
          data={orders}
          columns={poColumns}
          getRowId={(v) => v.po.id}
          onRowClick={(v) => router.push(`/ecommerce/purchases?po=${v.po.ref}`)}
          pageSize={10}
          caption="Purchase orders"
          empty={
            <EmptyState icon={<TruckIcon />} title="No purchase orders yet" />
          }
        />
      </Panel>
      {bills.length ? (
        <Panel title="Bills">
          <ul className="divide-y divide-line">
            {bills.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span>
                  <MonoRef value={b.ref} />{" "}
                  <span className="text-ink-4">
                    due {formatDate(b.dueDate, "short")}
                  </span>
                </span>
                <span className="tabular-nums">{formatRWF(b.net + b.vat)}</span>
                <Chip
                  tone={b.status === "paid" ? "success" : "info"}
                  className="capitalize"
                >
                  {b.status}
                </Chip>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </DetailPage>
  );
}
