"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertOctagonIcon,
  BoxesIcon,
  ClockIcon,
  PackageXIcon,
  TrendingDownIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { KpiCard, KpiRow } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { EmptyState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { MonoRef } from "@/components/ui/money";
import { ecommerceApi, useQuery } from "@/data/api";
import { reorderQty } from "@/data/selectors/ecommerce";
import { formatCompactRWF, formatDate, formatRWF } from "@/lib/format";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL, ProductCell } from "./parts";
import {
  QuickPoModal,
  StockAdjustDialog,
  type AdjustTarget,
  type ReorderTarget,
} from "./stock";

type Data = Awaited<ReturnType<typeof ecommerceApi.getInventory>>;
type Row = Data["rows"][number];
type Move = Data["recent"][number];
const TABS = ["all", "low", "out", "overstock", "movements"] as const;
const SPEC = {
  tab: { ...parseAsEnum(TABS), default: "all" as (typeof TABS)[number] },
  q: { ...parseAsString, default: "" },
  category: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  supplier: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
};
const col = createColumnHelper<typeof dataTableFeatures, Row>();
const mcol = createColumnHelper<typeof dataTableFeatures, Move>();
const maxOf = (r: Row) => r.product.maxStock ?? r.product.lowStockAt * 4;

/** S30 inventory: stock position per product, Adjust stock dialog (Undo, approval > 100,000). */
export function InventoryPage() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => ecommerceApi.getInventory(), []);
  const sup = useQuery(() => ecommerceApi.listSuppliers(), []);
  const canEdit = useCan("ecommerce", "edit", { department: "ecommerce" });
  const [adjust, setAdjust] = useState<AdjustTarget>();
  const [reorder, setReorder] = useState<ReorderTarget>();
  const d = data.data;
  const all = useMemo(
    () => (d?.rows ?? []).filter((r) => r.product.status === "active"),
    [d],
  );
  const needle = q.q.trim().toLowerCase();
  const base = all.filter(
    (r) =>
      (!needle ||
        [r.product.name, r.product.sku, r.product.barcode ?? ""].some((x) =>
          x.toLowerCase().includes(needle),
        )) &&
      (!q.category.length || q.category.includes(r.product.category)) &&
      (!q.supplier.length || q.supplier.includes(r.product.supplierId)),
  );
  const inTab = (r: Row, t: (typeof TABS)[number]) =>
    t === "low"
      ? r.state === "low"
      : t === "out"
        ? r.state === "out"
        : t === "overstock"
          ? r.onHand > maxOf(r)
          : true;
  const rows = base
    .filter((r) => inTab(r, q.tab))
    .sort(
      (a, b) =>
        a.available -
        a.product.lowStockAt -
        (b.available - b.product.lowStockAt),
    );
  const toAdjust = (r: Row): AdjustTarget => ({
    product: r.product,
    variantId: r.variantId,
    onHand: r.onHand,
    reserved: r.reserved,
    available: r.available,
  });
  const toReorder = (r: Row): ReorderTarget => ({
    product: r.product,
    variantId: r.variantId,
    suggested: reorderQty(r),
  });

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((r) => r.product.name, {
          id: "product",
          header: "Product",
          cell: (c) => (
            <span className="block min-w-52"><ProductCell
              product={c.row.original.product}
              sku={c.row.original.product.sku}
            /></span>
          ),
        }),
        col.accessor((r) => r.onHand, {
          id: "onHand",
          header: "On hand",
          meta: { numeric: true },
        }),
        col.accessor((r) => r.reserved, {
          id: "reserved",
          header: "Reserved",
          meta: { numeric: true, hideBelow: "lg" },
        }),
        col.accessor((r) => r.available, {
          id: "available",
          header: "Available",
          cell: (c) => (
            <span
              className={cn(
                "font-semibold tabular-nums",
                c.row.original.state === "out"
                  ? "text-danger"
                  : c.row.original.state === "low"
                    ? "text-warning"
                    : "text-success",
              )}
            >
              {c.getValue()}
            </span>
          ),
          meta: { numeric: true },
        }),
        col.display({
          id: "level",
          header: "Stock level",
          cell: (c) => {
            const r = c.row.original;
            const max = Math.max(maxOf(r), r.onHand, 1);
            return (
              <span
                className="relative block h-2 w-28 rounded-full bg-subtle"
                role="img"
                aria-label={`${r.available} of max ${maxOf(r)}`}
              >
                <span
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full",
                    r.state === "out"
                      ? "bg-danger"
                      : r.state === "low"
                        ? "bg-warning-fill"
                        : "bg-success",
                  )}
                  style={{
                    width: `${Math.min(100, (Math.max(0, r.available) / max) * 100)}%`,
                  }}
                />
                <span
                  className="absolute -inset-y-0.5 w-0.5 bg-ink-3"
                  style={{ left: `${(r.product.lowStockAt / max) * 100}%` }}
                />
              </span>
            );
          },
          meta: { hideBelow: "xl" },
        }),
        col.accessor((r) => r.incoming, {
          id: "incoming",
          header: "Incoming",
          cell: (c) =>
            c.getValue() ? (
              <span className="text-[13px]">
                <span className="tabular-nums">+{c.getValue()}</span>
                {c.row.original.incomingPo ? (
                  <span className="block text-xs text-ink-4">
                    <Link
                      href={`/ecommerce/purchases/${c.row.original.incomingPo.ref}`}
                      className="font-mono hover:underline"
                    >
                      {c.row.original.incomingPo.ref}
                    </Link>{" "}
                    · {formatDate(c.row.original.incomingPo.due, "short")}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="text-ink-4">–</span>
            ),
          meta: { hideBelow: "md" },
        }),
        ...(d?.seesCost
          ? [
              col.accessor((r) => r.value, {
                id: "value",
                header: "Value (at cost)",
                cell: (c) => (
                  <span className="tabular-nums">
                    {formatRWF(c.getValue())}
                  </span>
                ),
                meta: { numeric: true, hideBelow: "lg" },
              }),
            ]
          : []),
        col.display({
          id: "actions",
          header: () => <span className="sr-only">Actions</span>,
          cell: (c) =>
            canEdit ? (
              <span
                className="flex items-center justify-end gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAdjust(toAdjust(c.row.original))}
                >
                  Adjust
                </Button>
                <ActionMenu
                  items={[
                    {
                      label: "Reorder",
                      onSelect: () => setReorder(toReorder(c.row.original)),
                    },
                    {
                      label: "Open product",
                      onSelect: () =>
                        router.push(
                          `/ecommerce/products?product=${encodeURIComponent(c.row.original.product.sku)}`,
                        ),
                    },
                  ]}
                />
              </span>
            ) : null,
        }),
      ]),
    [d?.seesCost, canEdit, router],
  );
  const mcolumns = useMemo(
    () =>
      mcol.columns([
        mcol.accessor((m) => m.movement.at, {
          id: "at",
          header: "When",
          cell: (c) => (
            <span className="whitespace-nowrap">
              {formatDate(c.getValue(), "datetime")}
            </span>
          ),
        }),
        mcol.accessor((m) => m.product.name, {
          id: "product",
          header: "Product",
          cell: (c) => (
            <ProductCell
              product={c.row.original.product}
              sku={c.row.original.product.sku}
              size="xs"
            />
          ),
        }),
        mcol.accessor((m) => m.label, {
          id: "what",
          header: "Movement",
          cell: (c) => (
            <span>
              {c.getValue()}
              {c.row.original.ref ? (
                <>
                  {" "}
                  ·{" "}
                  {c.row.original.href ? (
                    <Link
                      className="font-mono text-brand hover:underline"
                      href={c.row.original.href}
                    >
                      {c.row.original.ref}
                    </Link>
                  ) : (
                    <MonoRef value={c.row.original.ref} />
                  )}
                </>
              ) : null}
            </span>
          ),
        }),
        mcol.accessor((m) => m.movement.qty, {
          id: "qty",
          header: "Qty",
          cell: (c) => (
            <span
              className={cn(
                "font-semibold tabular-nums",
                c.getValue() < 0 ? "text-danger" : "text-success",
              )}
            >
              {c.getValue() > 0 ? "+" : ""}
              {c.getValue()}
            </span>
          ),
          meta: { numeric: true },
        }),
        mcol.accessor((m) => m.by ?? "", {
          id: "by",
          header: "By",
          meta: { hideBelow: "md" },
        }),
      ]),
    [],
  );

  const k = d?.kpis;
  return (
    <ListPage
      title="Inventory"
      count={d ? all.length : undefined}
      description={
        d
          ? `${all.length} products · Main store, Kicukiro`
          : "Stock on hand, reserved and incoming"
      }
      error={data.error && !d ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <ExportMenu
            title="Inventory"
            module="ecommerce"
            noun="products"
            rows={rows}
            columns={[
              { header: "SKU", value: (r) => r.product.sku },
              { header: "Product", value: (r) => r.product.name },
              { header: "On hand", value: (r) => r.onHand },
              { header: "Reserved", value: (r) => r.reserved },
              { header: "Available", value: (r) => r.available },
              { header: "Reorder point", value: (r) => r.product.lowStockAt },
              { header: "Incoming", value: (r) => r.incoming },
            ]}
          />
          {canEdit ? (
            <Button asChild>
              <Link href="/ecommerce/purchases">Receive stock</Link>
            </Button>
          ) : null}
        </>
      }
      kpis={
        k ? (
          <KpiRow>
            {d.seesCost ? (
              <KpiCard
                label="Stock value (at cost)"
                icon={<BoxesIcon />}
                value={formatCompactRWF(k.value)}
                unit="RWF"
                valueTitle={`${formatRWF(k.value)} RWF`}
              />
            ) : null}
            <KpiCard
              label="Below reorder point"
              icon={<TriangleAlertIcon />}
              value={k.low}
              sub={
                d.seesCost
                  ? `Reorder value ${formatCompactRWF(k.reorderValue)} RWF`
                  : undefined
              }
              href="/ecommerce/inventory?tab=low"
            />
            <KpiCard
              label="Out of stock"
              icon={<PackageXIcon />}
              value={k.out}
              href="/ecommerce/inventory?tab=out"
            />
            {d.seesCost ? (
              <KpiCard
                label="Write-offs this month"
                icon={<TrendingDownIcon />}
                value={formatCompactRWF(k.writeOffs)}
                unit="RWF"
              />
            ) : null}
          </KpiRow>
        ) : undefined
      }
      banner={
        d?.pending.length ? (
          <p
            role="status"
            className="flex items-center gap-2 rounded-[12px] border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning"
          >
            <ClockIcon className="size-4 shrink-0" aria-hidden />
            {d.pending.length} write-off{d.pending.length > 1 ? "s" : ""} over
            100,000 RWF waiting for approval (
            {d.pending.map((a) => a.ref).join(", ")}). Stock moves once
            approved.
            <Link href="/approvals" className="ml-auto font-medium underline">
              Approvals
            </Link>
          </p>
        ) : null
      }
      toolbar={
        <ListToolbar
          search={
            q.tab === "movements"
              ? undefined
              : {
                  value: q.q,
                  onChange: (v) => setQ({ q: v }),
                  placeholder: "Product, SKU or barcode",
                }
          }
          chips={{
            options: TABS.map((t) => ({
              value: t,
              label: {
                all: "All",
                low: "Low stock",
                out: "Out of stock",
                overstock: "Overstock",
                movements: "Recent movements",
              }[t],
              count:
                t === "movements"
                  ? undefined
                  : base.filter((r) => inTab(r, t)).length,
              tone:
                t === "low" || t === "out" ? ("warning" as const) : undefined,
            })),
            value: q.tab,
            onChange: (v) => setQ({ tab: v }),
            label: "Stock",
          }}
          filters={
            q.tab === "movements"
              ? []
              : [
                  {
                    key: "category",
                    label: "Category",
                    options: Object.entries(CATEGORY_LABEL).map(
                      ([value, label]) => ({ value, label }),
                    ),
                    value: q.category,
                    onChange: (v) => setQ({ category: v }),
                  },
                  {
                    key: "supplier",
                    label: "Supplier",
                    options: (sup.data ?? []).map((s) => ({
                      value: s.supplier.id,
                      label: s.supplier.name,
                    })),
                    value: q.supplier,
                    onChange: (v) => setQ({ supplier: v }),
                  },
                ]
          }
          resultCount={d && q.tab !== "movements" ? rows.length : undefined}
          noun="products"
        />
      }
      panel={
        <>
          {adjust ? (
            <StockAdjustDialog
              target={adjust}
              showCost={d?.seesCost}
              onClose={() => setAdjust(undefined)}
              onReorder={() => {
                const r = all.find((x) => x.variantId === adjust.variantId);
                setAdjust(undefined);
                if (r) setReorder(toReorder(r));
              }}
            />
          ) : null}
          {reorder ? (
            <QuickPoModal
              target={reorder}
              suppliers={(sup.data ?? []).map((s) => s.supplier)}
              onClose={() => setReorder(undefined)}
            />
          ) : null}
        </>
      }
    >
      {q.tab === "movements" ? (
        <DataTable
          data={d?.recent ?? []}
          columns={mcolumns}
          getRowId={(m) => m.movement.id}
          loading={data.loading && !d}
          pageSize={20}
          caption="Recent stock movements"
          mobileCard={(m) => (
            <div className="flex items-center gap-3">
              <ProductCell
                product={m.product}
                sku={m.label + (m.ref ? ` · ${m.ref}` : "")}
                size="xs"
              />
              <span
                className={cn(
                  "ml-auto font-semibold tabular-nums",
                  m.movement.qty < 0 ? "text-danger" : "text-success",
                )}
              >
                {m.movement.qty > 0 ? "+" : ""}
                {m.movement.qty}
              </span>
            </div>
          )}
          empty={
            <EmptyState icon={<BoxesIcon />} title="No stock movements yet" />
          }
        />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(r) => r.product.id}
          loading={data.loading && !d}
          rowTone={(r) =>
            r.state === "out"
              ? "danger"
              : r.state === "low"
                ? "warning"
                : undefined
          }
          pageSize={20}
          caption="Inventory"
          mobileCard={(r) => (
            <div className="flex flex-col gap-2">
              <ProductCell product={r.product} sku={r.product.sku} />
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-ink-3 tabular-nums">
                  On hand {r.onHand} · reserved {r.reserved} ·{" "}
                  <strong
                    className={
                      r.state === "in-stock"
                        ? "text-success"
                        : r.state === "low"
                          ? "text-warning"
                          : "text-danger"
                    }
                  >
                    {r.available} available
                  </strong>
                </span>
                {canEdit ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setAdjust(toAdjust(r))}
                  >
                    Adjust
                  </Button>
                ) : null}
              </div>
            </div>
          )}
          empty={
            <EmptyState
              icon={q.tab === "out" ? <AlertOctagonIcon /> : <BoxesIcon />}
              title={
                q.tab === "out"
                  ? "Nothing is out of stock"
                  : q.tab === "low"
                    ? "Nothing is below its reorder point"
                    : "No products match"
              }
              description={
                q.tab === "all"
                  ? "Clear a filter or search another name."
                  : "Good news. Check back after today's sales."
              }
            />
          }
        />
      )}
    </ListPage>
  );
}
