/** Company billing (S158). */
import { http, newKey } from "../http/client.ts";

const base = { baseURL: "/api/platform/v1" };
const get = async <T>(url: string) => (await http.get<T>(url, base)).data;
const post = async (url: string, body?: unknown) => void (await http.post(url, body, { ...base, idempotencyKey: newKey() }));
const put = async (url: string, body: unknown) => void (await http.put(url, body, base));

export type BillingSettings = { enabled: boolean; billingCompanyId: string | null; graceDays: number };
export type BillingPlan = { code: string; name: string; monthly: string | number; active: boolean };
export type BillingInvoice = { id: string; ref: string; company: string; companyStatus: string; period: string; plan: string; amount: string | number; dueOn: string; status: string };
export const billingSettings = () => get<BillingSettings>("/billing/settings");
export const saveBillingSettings = (body: BillingSettings) => put("/billing/settings", body);
export const billingPlans = () => get<BillingPlan[]>("/billing/plans");
export const saveBillingPlan = (body: BillingPlan) => put("/billing/plans", body);
export const billingInvoices = () => get<BillingInvoice[]>("/billing/invoices");
export const runBilling = () => post("/billing/run");
export const requestInvoicePayment = (id: string, body: { method: string; phone: string }) => post(`/billing/invoices/${id}/request-payment`, body);
export const voidInvoice = (id: string) => post(`/billing/invoices/${id}/void`);
