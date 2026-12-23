/** Server implementation of `data/contracts/real-estate-ops.ts`. See docs/integration-B0.md. */
import { ifMatch } from "../http/versions.ts";
import type * as contract from "../contracts/real-estate-ops.ts";
import { http } from "../http/client.ts";
import { all, filled, get, post, str } from "./real-estate-wire.ts";

// Pure form validation.
export { issueErrors, listingErrors, canEditCommissionRules } from "../rules/real-estate-ops.ts";

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;
const enc = encodeURIComponent;
/* eslint-disable @typescript-eslint/no-explicit-any -- server rows before they are reshaped */

export const listTenancies: typeof contract.listTenancies = async () => (await all<R<typeof contract.listTenancies>[number]>("/tenancies")).items;

export const pageTenancies: typeof contract.pageTenancies = (p) => get("/tenancies", p);

export const getTenantDetail: typeof contract.getTenantDetail = async (slug) => {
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
export const renewLease: typeof contract.renewLease = (leaseId, input) => post(`/leases/${leaseId}/renew`, { ...input, rent: str(input.rent) });
export const endLease: typeof contract.endLease = (leaseId, input) => post(`/leases/${leaseId}/end`, input, ifMatch(leaseId));

export const listLandlordSummaries: typeof contract.listLandlordSummaries = async () =>
  (await all<R<typeof contract.listLandlordSummaries>[number]>("/landlords/summaries")).items;
export const pageLandlordSummaries: typeof contract.pageLandlordSummaries = (p) => get("/landlords/summaries", p);
export const getLandlordStatement: typeof contract.getLandlordStatement = (slug, period) => get(`/landlords/${enc(slug)}/statements/${enc(period)}`);
export const requestPayout: typeof contract.requestPayout = ({ landlordId, amount, note, ...rest }) =>
  post(`/landlords/${landlordId}/payouts`, filled({ ...rest, amount: str(amount), note: note?.trim() }));
// Without accountId the server picks the company account that matches the method.
export const payPayout: typeof contract.payPayout = (payoutId, accountId) => post(`/payouts/${payoutId}/pay`, { accountId });

export const getCommissions: typeof contract.getCommissions = async (periods, chartMonths = 6) => {
  const d = await get<R<typeof contract.getCommissions>>("/commissions", { periods: periods.join(","), chartMonths });
  const link = (r: (typeof d.rows)[number]) => ({
    ...r,
    ...(r.source === "sale"
      ? { commissionId: r.id, sourceHref: r.sourceRef && `/real-estate/sales/${r.sourceRef}` }
      : { sourceHref: `/real-estate/landlords/${r.landlordSlug}?period=${r.period}` }),
  });
  return { ...d, rows: d.rows.map(link), prevRows: d.prevRows.map(link) };
};
export const markCommissionReceived: typeof contract.markCommissionReceived = (commissionId, input) => post(`/commissions/${commissionId}/receive`, input);
export const requestCommissionAdjustment: typeof contract.requestCommissionAdjustment = (commissionId, amount, reason) =>
  post(`/commissions/${commissionId}/adjustments`, { amount: str(amount), reason: reason.trim() });

export const getCommissionRules: typeof contract.getCommissionRules = async () =>
  (await all<R<typeof contract.getCommissionRules>[number]>("/commission-rules")).items.sort((a, b) => a.landlord.name.localeCompare(b.landlord.name));
export const setCommissionRate: typeof contract.setCommissionRate = async ({ landlordId, propertyId, bps }) =>
  (await http.put(`/commission-rules/${propertyId ? `properties/${propertyId}` : `landlords/${landlordId}`}`, { bps }, ifMatch(propertyId ?? landlordId))).data;

export const listTickets: typeof contract.listTickets = async () => {
  const { items, kpis, people } = await all<any, any>("/maintenance");
  return { tickets: items, kpis, people };
};
export const getTicket: typeof contract.getTicket = (ref) => get(`/maintenance/${enc(ref)}`);
export const reportIssue: typeof contract.reportIssue = (input) => post("/maintenance", filled({ ...input, estCost: str(input.estCost), status: undefined }));
export const updateTicket: typeof contract.updateTicket = async (id, patch) => {
  const { data } = await http.patch(`/maintenance/${id}`, { ...patch, estCost: str(patch.estCost) }, ifMatch(id));
  return data;
};
export const restoreTicket: typeof contract.restoreTicket = async (before) => {
  await post(`/maintenance/${before.id}/undo`);
};
export const moveTicket: typeof contract.moveTicket = (id, status) => post(`/maintenance/${id}/status`, { status }, ifMatch(id));
export const closeTicket: typeof contract.closeTicket = (id, input) => post(`/maintenance/${id}/close`, filled({ ...input, cost: str(input.cost) }));
export const requestTicketApproval: typeof contract.requestTicketApproval = (id) => post(`/maintenance/${id}/requisition`);

export const listSales: typeof contract.listSales = async () => {
  const { items, kpis } = await all<any, any>("/deals");
  return { deals: items, kpis };
};
export const getDeal: typeof contract.getDeal = (ref) => get(`/deals/${enc(ref)}`);
export const moveDealStage: typeof contract.moveDealStage = (id, to, input = {}) =>
  post(`/deals/${id}/stage`, filled({ ...input, stage: to, offerAmount: str(input.offerAmount), agreedPrice: str(input.agreedPrice) }), ifMatch(id));
export const recordBuyerPayment: typeof contract.recordBuyerPayment = (id, amount, reference, method = "bank", accountId) =>
  post(`/deals/${id}/payments`, { amount: str(amount), reference: reference.trim(), method, accountId });
export const createListing: typeof contract.createListing = (input) => post("/deals", filled({ ...input, price: str(input.price), upi: input.upi?.trim() }));
