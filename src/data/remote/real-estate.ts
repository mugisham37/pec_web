/** Server implementation of `demo/real-estate.ts`: same exports, same signatures. See docs/integration-B0.md. */
import { ifMatch } from "../http/versions.ts";
import type * as demo from "../demo/real-estate.ts";
import { http, newKey } from "../http/client.ts";
import { invoiceLabel, PROPERTY_TYPE_LABEL, shortMonth } from "../selectors/real-estate-views.ts";
import { all, filled, get, post, str } from "./real-estate-wire.ts";

export * from "./real-estate-ops.ts";
// Pure form validation; none of these read the demo store.
export { unitErrors, propertyBasicsErrors, leaseTermsErrors, remindedLeases } from "../rules/real-estate.ts";
export { issueErrors, listingErrors, canEditCommissionRules } from "../rules/real-estate-ops.ts";

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;
const enc = encodeURIComponent;
/* eslint-disable @typescript-eslint/no-explicit-any -- server rows before they are reshaped */

export const listProperties: typeof demo.listProperties = async () => (await all<R<typeof demo.listProperties>[number]>("/properties")).items;

export const getExpiringLeases: typeof demo.getExpiringLeases = async (days = 60) => (await get<any[]>("/leases/expiring", { days })).map((r) => r.lease);

const arrearsRow = (r: any) => ({ ...r, lastPaidAt: r.lastPaidOn });

export const getOverview: typeof demo.getOverview = async (period, months = 6) => {
  const o = await get<any>("/real-estate/overview", { period, months });
  return {
    ...o,
    series: o.series.map((s: any) => ({ ...s, label: shortMonth(s.period) })),
    byType: o.byType.map((t: any) => ({ ...t, label: PROPERTY_TYPE_LABEL[t.type as keyof typeof PROPERTY_TYPE_LABEL] })),
    arrears: o.arrears.map(arrearsRow),
  };
};

export const listPropertyCards: typeof demo.listPropertyCards = async () => (await all<R<typeof demo.listPropertyCards>[number]>("/properties/cards", { sort: "name" })).items;
export const pagePropertyCards: typeof demo.pagePropertyCards = (p) => get("/properties/cards", p);
export const pageArrears: typeof demo.pageArrears = async (p) => {
  const d = await get<any>("/real-estate/arrears", p);
  return { ...d, items: d.items.map(arrearsRow) };
};

export const getPropertyDetail: typeof demo.getPropertyDetail = async (slug) => {
  const d = await get<any>(`/properties/${enc(slug)}`);
  return {
    ...d,
    arrears: d.arrears.map((r: any) => arrearsRow({ ...r, property: d.property })),
    receipts: d.receipts.map((r: any) => ({ ...r, property: d.property })),
  };
};

export const getUnitDetail: typeof demo.getUnitDetail = async (propertySlug, label) => {
  const d = await get<any>(`/properties/${enc(propertySlug)}/units/${enc(label)}`);
  return {
    ...d,
    arrears: d.arrears && { ...d.arrears, items: d.arrears.items.map((i: any) => ({ ...i, label: invoiceLabel(i) })) },
    receipts: d.receipts.map((r: any) => ({ ...r, tenant: d.tenant, property: d.property })),
  };
};

const unitBody = <T extends { rent?: number }>(u: T) => ({ ...u, rent: str(u.rent) });

export const createProperty: typeof demo.createProperty = (input) =>
  post("/properties", filled({ ...input, units: input.units.map(unitBody) }));
export const addUnits: typeof demo.addUnits = (propertyId, units) => post(`/properties/${propertyId}/units`, units.map(unitBody));
export const updateUnit: typeof demo.updateUnit = async (unitId, patch) => {
  await http.patch(`/units/${unitId}`, unitBody(patch), ifMatch(unitId));
};
export const removeUnit: typeof demo.removeUnit = async (unitId) => (await http.delete(`/units/${unitId}`)).data;
export const restoreUnit: typeof demo.restoreUnit = async (unit) => {
  await post(`/units/${unit.id}/restore`);
};
export const setPropertyArchived: typeof demo.setPropertyArchived = async (propertyId, archived) => {
  await post(`/properties/${propertyId}/archive`, { archived });
};
export const updateProperty: typeof demo.updateProperty = async (propertyId, patch) => {
  await http.patch(`/properties/${propertyId}`, patch, ifMatch(propertyId));
};

export const listLandlords: typeof demo.listLandlords = async () => (await all<R<typeof demo.listLandlords>[number]>("/landlords")).items;
export const createLandlord: typeof demo.createLandlord = (input) => post("/landlords", filled(input));
export const createTenant: typeof demo.createTenant = (input) => post("/tenants", filled(input));

export const createLease: typeof demo.createLease = (input) =>
  post(
    "/leases",
    filled({
      ...input,
      rent: str(input.rent),
      deposit: str(input.deposit),
      serviceCharge: str(input.serviceCharge),
      moveIn: input.moveIn && filled(input.moveIn),
    }),
  );

export const getLease: typeof demo.getLease = async (ref) => {
  const d = await get<any>(`/leases/${enc(ref)}`);
  return {
    ...d,
    schedule: d.schedule.map((s: any) => ({ ...s, label: invoiceLabel(s.invoice) })),
    arrears: { ...d.arrears, items: d.arrears.items.map((i: any) => ({ ...i, label: invoiceLabel(i) })) },
    receipts: d.receipts.map((r: any) => ({ ...r, tenant: d.tenant, property: d.property })),
  };
};

export const recordLeasePayment: typeof demo.recordLeasePayment = async (input) => {
  const r = await post<any>(`/leases/${input.leaseId}/payments`, filled({
    amount: str(input.amount),
    method: input.method,
    reference: input.reference.trim(),
    date: input.date,
    payerPhone: input.phone,
    note: input.note?.trim(),
    accountId: input.accountId,
  }));
  return { ref: r.receiptRef, amount: r.amount, lines: r.payments, balanceAfter: r.balanceAfter };
};

export const reverseReceipt: typeof demo.reverseReceipt = async (ref, reason) => {
  await http.post(`/rent-receipts/${enc(ref)}/reverse`, filled({ reason }), { idempotencyKey: newKey() });
};

export const getReceipt: typeof demo.getReceipt = async (ref) => {
  const r = await get<any>(`/rent-receipts/${enc(ref)}`);
  return { ...r, lines: r.lines.map((l: any) => ({ ...l, label: l.kind ? invoiceLabel(l) : "Rent" })) };
};

export const listReceipts: typeof demo.listReceipts = async () => (await all<R<typeof demo.listReceipts>[number]>("/rent-receipts")).items;
export const pageReceipts: typeof demo.pageReceipts = (p) => get("/rent-receipts", p);
export const listArrears: typeof demo.listArrears = async (propertyId) => (await all<any>("/real-estate/arrears", { propertyId })).items.map(arrearsRow);
export const sendRentReminders: typeof demo.sendRentReminders = (leaseIds, channel, message) => post("/leases/reminders", { leaseIds, channel, message });
export const getRemindedLeases: typeof demo.getRemindedLeases = async () => {
  const since = Date.now() - 7 * 86_400_000;
  const { items } = await all<{ leaseId: string; lastReminderAt?: string }>("/real-estate/arrears");
  return new Set(items.filter((r) => r.lastReminderAt && Date.parse(r.lastReminderAt) >= since).map((r) => r.leaseId));
};

export const getLeaseSetup: typeof demo.getLeaseSetup = () => get("/leases/setup-options");
export const listPayableLeases: typeof demo.listPayableLeases = async () => (await all<R<typeof demo.listPayableLeases>[number]>("/leases/payable")).items;

export const getLetterhead: typeof demo.getLetterhead = async () => {
  const { company } = await get<{ company: { name: string; profile?: { tin?: string; address?: string } } }>("/me");
  return { name: company.name, tin: company.profile?.tin ?? "", address: company.profile?.address ?? "" };
};
export const getDocumentUrl: typeof demo.getDocumentUrl = async (id) => (await get<{ url: string }>(`/documents/${id}/download`)).url;
