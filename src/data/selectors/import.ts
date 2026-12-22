/** S60: the lookup context the import checker needs, built from the store. */
import type { ImportContext } from "../../domain/import-rules.ts";
import { personKey } from "../../domain/import.ts";
import { today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { isActiveLease } from "./real-estate.ts";

export function importContext(db: DB, asOf = today()): ImportContext {
  const tenantName = new Map(db.tenants.map((t) => [t.id, t.name]));
  const occupied = new Map<string, string>();
  for (const l of db.leases)
    if (isActiveLease(l, asOf) || (l.status === "active" && l.start > asOf))
      occupied.set(l.unitId, tenantName.get(l.tenantId) ?? "someone");
  const digits = (s?: string) => (s ?? "").replace(/\D/g, "");
  return {
    today: asOf,
    booksStart: db.company.booksStart,
    lockedMonths: db.monthCloses
      .filter((m) => m.status === "locked")
      .map((m) => m.period),
    properties: db.properties.map((p) => ({
      id: p.id,
      name: p.name,
      district: p.district,
    })),
    units: db.units.map((u) => ({
      id: u.id,
      propertyId: u.propertyId,
      label: u.label,
      occupiedBy: occupied.get(u.id),
    })),
    landlords: db.landlords.map((l) => ({ id: l.id, name: l.name })),
    suppliers: db.suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      tin: s.tin,
    })),
    accounts: db.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      numberMasked: a.numberMasked,
    })),
    people: [
      ...db.tenants.map((t) => ({
        key: personKey({
          nationalId:
            digits(t.idNumber).length === 16 ? digits(t.idNumber) : undefined,
          phone: t.contact.phone,
          name: t.name,
        }),
        id: t.id,
        label: t.name,
      })),
      ...db.tenants.map((t) => ({
        key: personKey({ phone: t.contact.phone, name: t.name }),
        id: t.id,
        label: t.name,
      })),
      ...db.customers.map((c) => ({
        key: personKey({
          nationalId: c.tin,
          phone: c.contact.phone,
          name: c.name,
        }),
        id: c.id,
        label: c.name,
      })),
    ],
    skus: db.products.map((p) => ({
      key: p.sku.toUpperCase(),
      id: p.id,
      label: p.name,
    })),
    statementKeys: db.statementLines.map((l) => ({
      key: `${l.date}|${l.amount}|${l.description.toLowerCase()}|${l.accountId}`,
      id: l.id,
      label: l.description,
    })),
  };
}
