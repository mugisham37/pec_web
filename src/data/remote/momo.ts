import { http, newKey } from "../http/client.ts";

export type MomoResult = { providerRef: string; status: "pending" | "success" | "failed" };
type Push = { phone: string; amount: number; method: "momo" | "airtel" };

export const requestLeaseMomo = async (leaseId: string, p: Push) =>
  (await http.post<MomoResult>(`/leases/${encodeURIComponent(leaseId)}/momo-requests`, { ...p, amount: String(p.amount) }, { idempotencyKey: newKey() })).data;

export const momoStatus = async (method: Push["method"], providerRef: string) =>
  (await http.get<MomoResult>(`/momo-requests/${encodeURIComponent(providerRef)}`, { params: { method } })).data;
