"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ArchiveIcon,
  CopyIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  ShoppingCartIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { CardGrid, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import { BarLineChart } from "@/components/charts";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ecommerceApi, useQuery, type ApiError } from "@/data/api";
import type { ProductInput } from "@/data/api/ecommerce";
import {
  marginOf,
  reorderQty,
  type ProductStock,
} from "@/data/selectors/ecommerce";
import type { Product } from "@/domain/ecommerce";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatPercent, formatRWF } from "@/lib/format";
import { chartColor } from "@/lib/tones";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { cn } from "@/lib/utils";
import {
  CATEGORY_LABEL,
  MarginChip,
  ProductCell,
  ProductThumb,
  StockChip,
} from "./parts";
import {
  QuickPoModal,
  StockAdjustDialog,
  StockMovementList,
  StockPositionPanel,
} from "./stock";

type Row = Awaited<ReturnType<typeof ecommerceApi.listProducts>>[number];
const CATS = [
  "all",
  "home-kitchen",
  "electronics",
  "beauty",
  "fashion",
  "groceries",
  "archived",
] as const;
type Cat = (typeof CATS)[number];
const SORTS = ["best", "name", "price", "margin", "stock"] as const;
const SPEC = {
  cat: { ...parseAsEnum(CATS), default: "all" as Cat },
  q: { ...parseAsString, default: "" },
  stock: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  supplier: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  sort: { ...parseAsEnum(SORTS), default: "best" as (typeof SORTS)[number] },
  view: {
    ...parseAsEnum(["grid", "table"] as const),
    default: "grid" as "grid" | "table",
  },
  page: { ...parseAsString, default: "1" },
  product: { ...parseAsString, default: "", history: "push" as const },
  new: { ...parseAsString, default: "" },
};
const PAGE = 24;
const col = createColumnHelper<typeof dataTableFeatures, Row>();

/** One product tile: photo (icon tile), stock chip, price, margin (managers), sold this month. */
export function ProductCard({
  r,
  active,
  onOpen,
}: {
  r: Row;
  active?: boolean;
  onOpen: () => void;
}) {
  const m = marginOf(r.product);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active || undefined}
      className={cn(
        "group flex flex-col overflow-hidden rounded-card border bg-surface text-left shadow-xs transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-brand-ring focus-visible:outline-none",
        active ? "border-brand ring-2 ring-brand-ring" : "border-line",
        r.product.status === "archived" && "opacity-70",
      )}
    >
      <div className="relative">
        <ProductThumb
          product={r.product}
          size="fill"
          className="aspect-[4/3] w-full"
        />
        <StockChip
          available={r.available}
          reorderAt={r.product.lowStockAt}
          className="absolute top-3 left-3 bg-surface/95 shadow-xs"
        />
        {r.product.status === "archived" ? (
          <Chip tone="neutral" className="absolute top-3 right-3">
            Archived
          </Chip>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 md:p-4">
        <div className="truncate font-semibold">{r.product.name}</div>
        <div className="truncate text-[13px] text-ink-4">
          <span className="font-mono">{r.product.sku}</span> ·{" "}
          {CATEGORY_LABEL[r.product.category]}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="text-base font-semibold tabular-nums md:text-lg">
            {formatRWF(r.product.price)}{" "}
            <span className="text-xs font-normal text-ink-4">RWF</span>
          </span>
          {r.cost !== undefined ? <MarginChip pct={m.pct} /> : null}
        </div>
        <div className="text-[13px] text-ink-3">
          {r.sold} sold this month
          {r.product.pendingPrice ? (
            <Chip tone="warning" className="ml-2">
              Price change pending
            </Chip>
          ) : null}
        </div>
      </div>
    </button>
  );
}

/** S29 products: category tabs, grid or table, paged; ?product= opens the 560 panel. */
export function ProductsList() {
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => ecommerceApi.listProducts(), []);
  const sup = useQuery(() => ecommerceApi.listSuppliers(), []);
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  const all = useMemo(() => data.data ?? [], [data.data]);
  const needle = q.q.trim().toLowerCase();
  const base = all.filter(
    (r) =>
      (!needle ||
        [r.product.name, r.product.sku, r.product.barcode ?? ""].some((x) =>
          x.toLowerCase().includes(needle),
        )) &&
      (!q.stock.length || q.stock.includes(r.state)) &&
      (!q.supplier.length || q.supplier.includes(r.product.supplierId)),
  );
  const inCat = (r: Row, c: Cat) =>
    c === "archived"
      ? r.product.status === "archived"
      : r.product.status !== "archived" &&
        (c === "all" || r.product.category === c);
  const rows = base
    .filter((r) => inCat(r, q.cat))
    .sort((a, b) => {
      switch (q.sort) {
        case "name":
          return a.product.name.localeCompare(b.product.name);
        case "price":
          return b.product.price - a.product.price;
        case "margin":
          return marginOf(b.product).pct - marginOf(a.product).pct;
        case "stock":
          return a.available - b.available;
        default:
          return b.sold - a.sold;
      }
    });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const active = all.filter((r) => r.product.status !== "archived");
  const low = active.filter((r) => r.state === "low").length;
  const out = active.filter((r) => r.state === "out").length;
  const seesCost = all.some((r) => r.cost !== undefined);

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((r) => r.product.name, {
          id: "name",
          header: "Product",
          cell: (c) => (
            <ProductCell
              product={c.row.original.product}
              sku={c.row.original.product.sku}
              meta={CATEGORY_LABEL[c.row.original.product.category]}
            />
          ),
        }),
        col.accessor((r) => r.product.price, {
          id: "price",
          header: "Price",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true },
        }),
        col.accessor((r) => marginOf(r.product).pct, {
          id: "margin",
          header: "Margin",
          cell: (c) =>
            c.row.original.cost !== undefined ? (
              <MarginChip pct={c.getValue()} />
            ) : (
              "–"
            ),
          meta: { hideBelow: "md" },
        }),
        col.accessor((r) => r.available, {
          id: "stock",
          header: "Stock",
          cell: (c) => (
            <StockChip
              available={c.getValue()}
              reorderAt={c.row.original.product.lowStockAt}
            />
          ),
        }),
        col.accessor((r) => r.sold, {
          id: "sold",
          header: "Sold (month)",
          meta: { numeric: true, hideBelow: "lg" },
        }),
        col.accessor((r) => r.supplier, {
          id: "supplier",
          header: "Supplier",
          meta: { hideBelow: "xl" },
        }),
      ]),
    [],
  );

  const open = (r: Row) => setQ({ product: r.product.sku });
  return (
    <ListPage
      title="Products"
      count={data.data ? active.length : undefined}
      description={
        data.data
          ? `${low} low on stock · ${out} out of stock · ${new Set(active.map((r) => r.product.category)).size} categories`
          : "Catalogue, prices and stock"
      }
      error={data.error && !data.data ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <ExportMenu
            title="Products"
            module="ecommerce"
            noun="products"
            rows={rows}
            columns={[
              { header: "SKU", value: (r) => r.product.sku },
              { header: "Name", value: (r) => r.product.name },
              {
                header: "Category",
                value: (r) => CATEGORY_LABEL[r.product.category],
              },
              { header: "Price", value: (r) => r.product.price },
              ...(seesCost
                ? [{ header: "Cost", value: (r: Row) => r.cost ?? "" }]
                : []),
              { header: "Available", value: (r) => r.available },
              { header: "Sold this month", value: (r) => r.sold },
            ]}
          />
          {canCreate ? (
            <Button onClick={() => setQ({ new: "1" })}>
              <PlusIcon /> Add product
            </Button>
          ) : null}
        </>
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v, page: "1" }),
            placeholder: "Name, SKU or barcode",
          }}
          chips={{
            options: CATS.map((c) => ({
              value: c,
              label:
                c === "all"
                  ? "All"
                  : c === "archived"
                    ? "Archived"
                    : CATEGORY_LABEL[c],
              count: base.filter((r) => inCat(r, c)).length,
            })),
            value: q.cat,
            onChange: (v) => setQ({ cat: v, page: "1" }),
            label: "Category",
          }}
          filters={[
            {
              key: "stock",
              label: "Stock",
              options: [
                { value: "in-stock", label: "In stock" },
                { value: "low", label: "Low" },
                { value: "out", label: "Out of stock" },
              ],
              value: q.stock,
              onChange: (v) => setQ({ stock: v, page: "1" }),
            },
            {
              key: "supplier",
              label: "Supplier",
              options: (sup.data ?? []).map((s) => ({
                value: s.supplier.id,
                label: s.supplier.name,
              })),
              value: q.supplier,
              onChange: (v) => setQ({ supplier: v, page: "1" }),
            },
          ]}
          sort={{
            options: [
              { value: "best", label: "Best selling" },
              { value: "name", label: "Name" },
              { value: "price", label: "Price" },
              ...(seesCost
                ? [{ value: "margin" as const, label: "Margin" }]
                : []),
              { value: "stock", label: "Lowest stock" },
            ],
            value: q.sort,
            onChange: (v) => setQ({ sort: v }),
          }}
          view={{
            options: [
              { value: "grid", label: "Grid" },
              { value: "table", label: "Table" },
            ],
            value: q.view,
            onChange: (v) => setQ({ view: v }),
          }}
          resultCount={data.data ? rows.length : undefined}
          noun="products"
        />
      }
      panel={
        <>
          {q.product ? (
            <SidePanel
              open
              size="md"
              fullPageOnMobile
              onOpenChange={(o) => !o && setQ({ product: "" })}
              title={<span className="sr-only">Product {q.product}</span>}
            >
              <ProductBody
                sku={q.product}
                onArchived={() => setQ({ product: "" })}
              />
            </SidePanel>
          ) : null}
          {q.new ? (
            <ProductFormModal
              onClose={() => setQ({ new: "" })}
              onSaved={(p) => setQ({ new: "", product: p.sku })}
            />
          ) : null}
        </>
      }
    >
      {q.view === "table" ? (
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(r) => r.product.id}
          loading={data.loading && !data.data}
          onRowClick={open}
          activeRowId={all.find((r) => r.product.sku === q.product)?.product.id}
          isRowMuted={(r) => r.product.status === "archived"}
          mobileCard={(r) => (
            <div className="flex items-center gap-3">
              <ProductCell product={r.product} sku={r.product.sku} />
              <span className="ml-auto text-right">
                <span className="block text-sm font-semibold tabular-nums">
                  {formatRWF(r.product.price)}
                </span>
                <StockChip
                  available={r.available}
                  reorderAt={r.product.lowStockAt}
                />
              </span>
            </div>
          )}
          pageSize={PAGE}
          caption="Products"
          empty={
            <NoResultsState
              icon={<PackageIcon />}
              what="products"
              description="Clear a filter or try another name."
              onClear={() =>
                setQ({
                  cat: null,
                  q: null,
                  stock: null,
                  supplier: null,
                  page: null,
                })
              }
            />
          }
        />
      ) : data.loading && !data.data ? (
        <CardGrid min={240}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-72 rounded-card" />
          ))}
        </CardGrid>
      ) : shown.length ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] md:gap-4">
            {shown.map((r) => (
              <ProductCard
                key={r.product.id}
                r={r}
                active={r.product.sku === q.product}
                onOpen={() => open(r)}
              />
            ))}
          </div>
          {pages > 1 ? (
            <nav
              aria-label="Pages"
              className="flex items-center justify-between text-sm text-ink-3"
            >
              <span>
                Page {page} of {pages}
              </span>
              <span className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setQ({ page: String(page - 1) })}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => setQ({ page: String(page + 1) })}
                >
                  Next
                </Button>
              </span>
            </nav>
          ) : null}
        </>
      ) : (
        <div className="rounded-card border border-line bg-surface">
          {all.length ? (
            <NoResultsState
              icon={<PackageIcon />}
              what="products"
              description="Clear a filter or try another name."
              onClear={() =>
                setQ({
                  cat: null,
                  q: null,
                  stock: null,
                  supplier: null,
                  page: null,
                })
              }
            />
          ) : (
            <EmptyState
              icon={<PackageIcon />}
              title="No products yet"
              description={
                all.length
                  ? "Clear a filter or try another name."
                  : "Add your first product to start selling."
              }
              action={
                canCreate && !all.length ? (
                  <Button onClick={() => setQ({ new: "1" })}>
                    <PlusIcon /> Add product
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      )}
    </ListPage>
  );
}

/** Product detail: prices and margin, stock position, 30-day sales, movements, supplier, actions. */
export function ProductBody({
  sku,
  onArchived,
}: {
  sku: string;
  onArchived?: () => void;
}) {
  const q = useQuery(() => ecommerceApi.getProduct(sku), [sku]);
  const sup = useQuery(() => ecommerceApi.listSuppliers(), []);
  const canEdit = useCan("ecommerce", "edit", { department: "ecommerce" });
  const [modal, setModal] = useState<
    "edit" | "adjust" | "reorder" | "archive"
  >();
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This product doesn't exist."
        description={`No product with SKU ${sku}.`}
      />
    ) : (
      <ErrorState
        title="Couldn't load the product"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={10} />;
  const d = q.data;
  const p = d.product;
  const s = d.stock;
  const m = marginOf(p);
  const variant = d.variants[0]?.variant;
  const archived = p.status === "archived";
  const delta = d.unitsPrev30
    ? (d.units30 - d.unitsPrev30) / d.unitsPrev30
    : undefined;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-4">
        <ProductThumb product={p} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-balance">{p.name}</h2>
          <p className="text-[13px] text-ink-3">
            <span className="font-mono">{p.sku}</span> ·{" "}
            {CATEGORY_LABEL[p.category]}
          </p>
          {p.barcode ? (
            <p className="text-xs text-ink-4">Barcode {p.barcode}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Chip tone={archived ? "neutral" : "success"} dot>
              {archived ? "Archived" : "Active"}
            </Chip>
            <StockChip available={s.available} reorderAt={p.lowStockAt} />
          </div>
        </div>
        {canEdit ? (
          <ActionMenu
            items={[
              {
                label: "Edit",
                icon: <PencilIcon />,
                onSelect: () => setModal("edit"),
              },
              {
                label: "Duplicate",
                icon: <CopyIcon />,
                onSelect: async () => {
                  try {
                    const c = await ecommerceApi.duplicateProduct(p.id);
                    notify.success(`Copy created: ${c.sku}`);
                  } catch (e) {
                    notify.error("Couldn't duplicate.", {
                      description: errorText(e),
                    });
                  }
                },
              },
              archived
                ? {
                    label: "Restore",
                    onSelect: async () => {
                      await ecommerceApi.setProductArchived(p.id, false);
                      notify.success(`${p.name} is back in the catalogue`);
                    },
                  }
                : {
                    label: "Archive",
                    icon: <ArchiveIcon />,
                    danger: true,
                    onSelect: () => setModal("archive"),
                  },
            ]}
          />
        ) : null}
      </div>

      <div className="grid grid-cols-3 divide-x divide-line rounded-[12px] border border-line">
        <div className="p-3">
          <div className="text-xs text-ink-4">Selling price</div>
          <div className="font-semibold tabular-nums">
            {formatRWF(p.price)}{" "}
            <span className="text-xs font-normal text-ink-4">RWF</span>
          </div>
          {p.pendingPrice ? (
            <div className="text-xs text-warning">
              → {formatRWF(p.pendingPrice)} awaiting approval
            </div>
          ) : null}
        </div>
        {d.seesCost ? (
          <>
            <div className="p-3">
              <div className="text-xs text-ink-4">Cost</div>
              <div className="font-semibold tabular-nums">
                {formatRWF(p.cost)}{" "}
                <span className="text-xs font-normal text-ink-4">RWF</span>
              </div>
              <div className="text-xs text-ink-4">avg. landed cost</div>
            </div>
            <div className="p-3">
              <div className="text-xs text-ink-4">Margin</div>
              <div
                className={cn(
                  "font-semibold tabular-nums",
                  m.pct < 0.2 ? "text-warning" : "text-success",
                )}
              >
                {formatRWF(m.margin)} · {formatPercent(m.pct)}
              </div>
              <div className="text-xs text-ink-4">
                on {formatRWF(m.net)} net of VAT
              </div>
            </div>
          </>
        ) : (
          <div className="col-span-2 p-3 text-[13px] text-ink-3">
            Price includes 18% VAT.
          </div>
        )}
      </div>
      <p className="-mt-3 text-xs text-ink-4">
        VAT 18% included · price changes by staff need manager approval
      </p>

      <StockPositionPanel
        onHand={s.onHand}
        reserved={s.reserved}
        available={s.available}
        incoming={s.incoming}
        incomingPo={s.incomingPo}
        reorderAt={p.lowStockAt}
        max={p.maxStock ?? p.lowStockAt * 4}
        actions={
          canEdit && variant && !archived ? (
            <>
              <Button size="sm" onClick={() => setModal("reorder")}>
                Reorder
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setModal("adjust")}
              >
                Adjust stock
              </Button>
            </>
          ) : undefined
        }
      />

      <section aria-label="Sales, last 30 days">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="font-semibold">Sales (30 days)</h3>
          <span className="text-[13px] text-ink-3 tabular-nums">
            {d.units30} sold · {formatRWF(d.revenue30)} RWF
            {delta !== undefined
              ? ` · ${delta >= 0 ? "+" : ""}${formatPercent(delta)}`
              : ""}
          </span>
        </div>
        <BarLineChart
          data={d.sales.map((x) => ({
            label: formatDate(x.date, "short"),
            units: x.units,
          }))}
          xKey="label"
          height={140}
          series={[
            { key: "units", label: "Units sold", color: chartColor.brand },
          ]}
        />
      </section>

      <section aria-label="Recent movements">
        <h3 className="mb-2 font-semibold">Recent movements</h3>
        <StockMovementList
          items={d.movements}
          limit={5}
          viewAllHref={`/ecommerce/products/${encodeURIComponent(p.sku)}`}
        />
      </section>

      {d.supplier ? (
        <Link
          href={`/ecommerce/suppliers/${d.supplier.slug}`}
          className="flex items-center gap-3 rounded-[12px] border border-line p-3 hover:bg-subtle"
        >
          <ShoppingCartIcon className="size-5 text-ink-4" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{d.supplier.name}</span>
            <span className="block text-xs text-ink-4">
              {d.supplier.leadTimeDays
                ? `Lead time ${d.supplier.leadTimeDays} days`
                : "Supplier"}
              {d.lastCost && d.seesCost
                ? ` · last price ${formatRWF(d.lastCost)}`
                : ""}
            </span>
          </span>
          <span className="text-sm font-medium text-brand">Open →</span>
        </Link>
      ) : null}

      {modal === "edit" ? (
        <ProductFormModal
          product={p}
          onClose={() => setModal(undefined)}
          onSaved={() => setModal(undefined)}
        />
      ) : null}
      {modal === "adjust" && variant ? (
        <StockAdjustDialog
          target={{
            product: p,
            variantId: variant.id,
            onHand: s.onHand,
            reserved: s.reserved,
            available: s.available,
          }}
          showCost={d.seesCost}
          onClose={() => setModal(undefined)}
          onReorder={() => setModal("reorder")}
        />
      ) : null}
      {modal === "reorder" && variant ? (
        <QuickPoModal
          target={{
            product: p,
            variantId: variant.id,
            suggested: reorderQty(s),
          }}
          suppliers={(sup.data ?? []).map((x) => x.supplier)}
          onClose={() => setModal(undefined)}
        />
      ) : null}
      <ConfirmDialog
        open={modal === "archive"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title={`Archive ${p.name}?`}
        description="It leaves the catalogue and the order form. Past orders and stock history stay."
        confirmLabel="Archive"
        danger
        onConfirm={async () => {
          try {
            await ecommerceApi.setProductArchived(p.id, true);
            toastUndo(`${p.name} archived`, () =>
              ecommerceApi.setProductArchived(p.id, false),
            );
            setModal(undefined);
            onArchived?.();
          } catch (e) {
            notify.error("Couldn't archive.", { description: errorText(e) });
          }
        }}
      />
    </div>
  );
}

/** Product page (phone / deep link). */
export function ProductPage({ sku }: { sku: string }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/ecommerce/products"
        className="text-sm text-ink-3 hover:underline"
      >
        ← Products
      </Link>
      <Panel>
        <ProductBody sku={sku} />
      </Panel>
    </div>
  );
}

/** Add or edit a product. Staff price edits go to the manager; margin shows net of VAT. */
export function ProductFormModal({
  product,
  onClose,
  onSaved,
}: {
  product?: Product;
  onClose: () => void;
  onSaved: (p: Product) => void;
}) {
  const sup = useQuery(() => ecommerceApi.listSuppliers(), []);
  const [f, setF] = useState<ProductInput>({
    name: product?.name ?? "",
    category: product?.category ?? "home-kitchen",
    price: product?.price ?? 0,
    cost: product?.cost ?? 0,
    supplierId: product?.supplierId ?? "",
    lowStockAt: product?.lowStockAt ?? 10,
    maxStock: product?.maxStock,
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const m = f.price ? marginOf({ price: f.price, cost: f.cost }) : undefined;
  const submit = async () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Enter the product name.";
    if (!f.price) e.price = "Enter the selling price.";
    if (!f.cost) e.cost = "Enter the cost.";
    if (!f.supplierId) e.supplier = "Choose the supplier.";
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (product) {
        const r = await ecommerceApi.updateProduct(product.id, f);
        if (r.pendingPrice)
          notify.warning("Saved. The new price waits for manager approval.");
        else
          toastUndo(`${f.name} updated`, () =>
            ecommerceApi.restoreProduct(r.before),
          );
        onSaved(product);
      } else {
        const p = await ecommerceApi.createProduct(f);
        notify.success(`${p.name} added · ${p.sku}`);
        onSaved(p);
      }
    } catch (err) {
      notify.error("Couldn't save the product.", {
        description: errorText(err),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title={product ? `Edit ${product.name}` : "Add product"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {product ? "Save changes" : "Add product"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          className="sm:col-span-2"
          label="Name"
          htmlFor="pf-name"
          required
          error={errs.name}
        >
          <Input
            id="pf-name"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </FormField>
        <FormField label="Category" htmlFor="pf-cat" required>
          <Select
            value={f.category}
            onValueChange={(v) =>
              setF({ ...f, category: v as Product["category"] })
            }
          >
            <SelectTrigger id="pf-cat">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(CATEGORY_LABEL).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="Supplier"
          htmlFor="pf-sup"
          required
          error={errs.supplier}
        >
          <Select
            value={f.supplierId || undefined}
            onValueChange={(v) => setF({ ...f, supplierId: v })}
          >
            <SelectTrigger id="pf-sup">
              <SelectValue placeholder="Choose supplier" />
            </SelectTrigger>
            <SelectContent>
              {(sup.data ?? []).map((s) => (
                <SelectItem key={s.supplier.id} value={s.supplier.id}>
                  {s.supplier.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="Selling price (incl. VAT)"
          htmlFor="pf-price"
          required
          error={errs.price}
        >
          <MoneyField
            id="pf-price"
            value={f.price || null}
            onChange={(v) => setF({ ...f, price: v ?? 0 })}
          />
        </FormField>
        <FormField
          label="Cost (per unit)"
          htmlFor="pf-cost"
          required
          error={errs.cost}
          helper={
            m
              ? `Margin ${formatRWF(m.margin)} · ${formatPercent(m.pct)} on ${formatRWF(m.net)} net of VAT`
              : undefined
          }
        >
          <MoneyField
            id="pf-cost"
            value={f.cost || null}
            onChange={(v) => setF({ ...f, cost: v ?? 0 })}
          />
        </FormField>
        <FormField
          label="Reorder point"
          htmlFor="pf-low"
          helper="Low-stock alert at this many units"
        >
          <Input
            id="pf-low"
            inputMode="numeric"
            value={String(f.lowStockAt)}
            onChange={(e) =>
              setF({
                ...f,
                lowStockAt: Number(e.target.value.replace(/\D/g, "")) || 0,
              })
            }
          />
        </FormField>
        <FormField
          label="Max stock"
          htmlFor="pf-max"
          helper="Reorders fill up to this"
        >
          <Input
            id="pf-max"
            inputMode="numeric"
            value={f.maxStock ? String(f.maxStock) : ""}
            onChange={(e) =>
              setF({
                ...f,
                maxStock:
                  Number(e.target.value.replace(/\D/g, "")) || undefined,
              })
            }
          />
        </FormField>
      </div>
    </Modal>
  );
}

export type { ProductStock };
