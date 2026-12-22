import type { DB } from "../schema.ts";

/** Display name for a URL segment that is a slug, ref or SKU (breadcrumbs, titles). */
export function entityName(db: DB, segment: string): string | undefined {
  const s = decodeURIComponent(segment);
  return (
    db.properties.find((x) => x.slug === s)?.name ??
    db.tenants.find((x) => x.slug === s)?.name ??
    db.landlords.find((x) => x.slug === s)?.name ??
    db.events.find((x) => x.slug === s)?.name ??
    db.users.find((x) => x.slug === s)?.name ??
    db.accounts.find((x) => x.slug === s)?.name ??
    db.products.find((x) => x.sku === s)?.name ??
    db.deals.find((x) => x.ref === s)?.title ??
    [db.leases, db.maintenance, db.deals, db.rentPayments, db.orders, db.purchaseOrders, db.returns, db.requisitions, db.invoices, db.bills, db.contracts, db.payouts]
      .map((rows: readonly { ref: string }[]) => rows.find((x) => x.ref === s)?.ref)
      .find(Boolean)
  );
}
