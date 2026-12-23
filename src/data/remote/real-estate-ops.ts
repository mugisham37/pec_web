/** Server implementation of `demo/real-estate-ops.ts`: same exports, same signatures. See docs/integration-B0.md. */
import { ifMatch } from "../http/versions.ts";
import type * as demo from "../demo/real-estate-ops.ts";
import { http } from "../http/client.ts";
import { all, filled, get, post, str } from "./real-estate-wire.ts";

// Pure form validation; none of these read the demo store.
export { issueErrors, listingErrors, canEditCommissionRules } from "../rules/real-estate-ops.ts";

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;
const enc = encodeURIComponent;
/* eslint-disable @typescript-eslint/no-explicit-any -- server rows before they are reshaped */

export const listTenancies: typeof demo.listTenancies = async () => (await all<R<typeof demo.listTenancies>[number]>("/tenancies")).items;

export const pageTenancies: typeof demo.pageTenancies = (p) => get("/tenancies", p);

export const getTenantDetail: typeof demo.getTenantDetail = async (slug) => {
  const d = await get<any>(`/tenants/${enc(slug)}`);
  return {
    ...d,
    receipts: d.receipts.map((r: any) => {
      const lease = d.leases.find((l: any) => l.lease.id === r.leaseId);
      return { ...r, tenant: d.tenant, property: lease?.property };
    }),
  };
};

// Lease, payout, commission, ticket and deal routes accept the id or the ref.
export const renewLease: typeof demo.renewLease = (leaseId, input) => post(`/leases/${leaseId}/renew`, { ...input, rent: str(input.rent) });
export const endLease: typeof demo.endLease = (leaseId, input) => post(`/leases/${leaseId}/end`, input, ifMatch(leaseId));

export const listLandlordSummaries: typeof demo.listLandlordSummaries = async () =>
  (await all<R<typeof demo.listLandlordSummaries>[number]>("/landlords/summaries")).items;
export const pageLandlordSummaries: typeof demo.pageLandlordSummaries = (p) => get("/landlords/summaries", p);
export const getLandlordStatement: typeof demo.getLandlordStatement = (slug, period) => get(`/landlords/${enc(slug)}/statements/${enc(period)}`);
export const requestPayout: typeof demo.requestPayout = ({ landlordId, amount, note, ...rest }) =>
  post(`/landlords/${landlordId}/payouts`, filled({ ...rest, amount: str(amount), note: note?.trim() }));
// Without accountId the server picks the company account that matches the method.
export const payPayout: typeof demo.payPayout = (payoutId, accountId) => post(`/payouts/${payoutId}/pay`, { accountId });

export const getCommissions: typeof demo.getCommissions = async (periods, chartMonths = 6) => {
  const d = await get<R<typeof demo.getCommissions>>("/commissions", { periods: periods.join(","), chartMonths });
  const link = (r: (typeof d.rows)[number]) => ({
    ...r,
    ...(r.source === "sale"
      ? { commissionId: r.id, sourceHref: r.sourceRef && `/real-estate/sales/${r.sourceRef}` }
      : { sourceHref: `/real-estate/landlords/${r.landlordSlug}?period=${r.period}` }),
  });
  return { ...d, rows: d.rows.map(link), prevRows: d.prevRows.map(link) };
};
export const markCommissionReceived: typeof demo.markCommissionReceived = (commissionId, input) => post(`/commissions/${commissionId}/receive`, input);
export const requestCommissionAdjustment: typeof demo.requestCommissionAdjustment = (commissionId, amount, reason) =>
  post(`/commissions/${commissionId}/adjustments`, { amount: str(amount), reason: reason.trim() });

export const getCommissionRules: typeof demo.getCommissionRules = async () =>
  (await all<R<typeof demo.getCommissionRules>[number]>("/commission-rules")).items.sort((a, b) => a.landlord.name.localeCompare(b.landlord.name));
export const setCommissionRate: typeof demo.setCommissionRate = async ({ landlordId, propertyId, bps }) =>
  (await http.put(`/commission-rules/${propertyId ? `properties/${propertyId}` : `landlords/${landlordId}`}`, { bps }, ifMatch(propertyId ?? landlordId))).data;

export const listTickets: typeof demo.listTickets = async () => {
  const { items, kpis, people } = await all<any, any>("/maintenance");
  return { tickets: items, kpis, people };
};
export const getTicket: typeof demo.getTicket = (ref) => get(`/maintenance/${enc(ref)}`);
export const reportIssue: typeof demo.reportIssue = (input) => post("/maintenance", filled({ ...input, estCost: str(input.estCost), status: undefined }));
export const updateTicket: typeof demo.updateTicket = async (id, patch) => {
  const { data } = await http.patch(`/maintenance/${id}`, { ...patch, estCost: str(patch.estCost) }, ifMatch(id));
  return data;
};
export const restoreTicket: typeof demo.restoreTicket = async (before) => {
  await post(`/maintenance/${before.id}/undo`);
};
export const moveTicket: typeof demo.moveTicket = (id, status) => post(`/maintenance/${id}/status`, { status }, ifMatch(id));
export const closeTicket: typeof demo.closeTicket = (id, input) => post(`/maintenance/${id}/close`, filled({ ...input, cost: str(input.cost) }));
export const requestTicketApproval: typeof demo.requestTicketApproval = (id) => post(`/maintenance/${id}/requisition`);

export const listSales: typeof demo.listSales = async () => {
  const { items, kpis } = await all<any, any>("/deals");
  return { deals: items, kpis };
};
export const getDeal: typeof demo.getDeal = (ref) => get(`/deals/${enc(ref)}`);
export const moveDealStage: typeof demo.moveDealStage = (id, to, input = {}) =>
  post(`/deals/${id}/stage`, filled({ ...input, stage: to, offerAmount: str(input.offerAmount), agreedPrice: str(input.agreedPrice) }), ifMatch(id));
export const recordBuyerPayment: typeof demo.recordBuyerPayment = (id, amount, reference, method = "bank", accountId) =>
  post(`/deals/${id}/payments`, { amount: str(amount), reference: reference.trim(), method, accountId });
export const createListing: typeof demo.createListing = (input) => post("/deals", filled({ ...input, price: str(input.price), upi: input.upi?.trim() }));
