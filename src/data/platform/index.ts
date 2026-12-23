/** Platform owner API (plan §11), through the staff client so the session, CSRF and 401 handling are shared. */
import { http, newKey, type Page } from "../http/client.ts";

/** shortcut: today's routes live under the staff prefix; change to "/api/platform/v1" when the server moves them. */
export const PLATFORM_BASE = "/api/v1/platform";
const base = { baseURL: PLATFORM_BASE };

const get = async <T>(url: string, params?: object) => (await http.get<T>(url, { ...base, params })).data;
const post = async <T = void>(url: string, body?: unknown) => (await http.post<T>(url, body, { ...base, idempotencyKey: newKey() })).data;
const put = async (url: string, body: unknown) => void (await http.put(url, body, base));
const del = async (url: string) => void (await http.delete(url, base));

export type Company = { id: string; name: string; slug: string; status: "active" | "suspended" | "archived"; createdAt: string; modules?: string[] };
export type Admin = { id: string; name: string; email: string; role: string; status: string; mfa: boolean };
export type PlatformUser = { id: string; name: string; email: string; role: string; status: string; lastLoginAt?: string | null };
export type Capability = "mobile-money" | "card" | "fiscal" | "tin";
export type ProviderId = { companyId: string; capability: Capability; provider: string };
export type Provider = ProviderId & { id: string; mode: "sim" | "sandbox" | "live"; enabled: boolean; credentialKeys: string[] };
export type ProviderCall = { id: string; provider: string; createdAt?: string; operation?: string; status?: string | number };
export type AuditRow = { id: string; at: string; actor: string; action: string; entity: string; company?: string; reason?: string };
export type Announcement = { id: string; message: string; level: "info" | "warning"; startsAt?: string; endsAt?: string };
export type QueueStats = { queues: { name: string; waiting: number; active: number; failed: number }[]; outboxLagSeconds?: number };

export const companies = (cursor?: string) => get<Page<Company>>("/companies", { cursor });
export const company = (id: string) => get<Company>(`/companies/${id}`);
export const admins = (id: string) => get<Admin[]>(`/companies/${id}/admins`);
export const createCompany = (body: { name: string; slug: string; tin: string; owner: { name: string; email: string } }) => post<Company>("/companies", body);
export const setCompanyStatus = (id: string, status: Company["status"], reason: string) => post(`/companies/${id}/status`, { status, reason });
export const setModules = (id: string, modules: string[]) => put(`/companies/${id}/modules`, { modules });
export const resetTwoStep = (id: string, userId: string, reason: string) => post(`/companies/${id}/users/${userId}/reset-2fa`, { reason });
export const startSupport = (companyId: string, reason: string, readOnly: boolean) => post("/impersonation", { companyId, reason, readOnly });
export const endSupport = () => del("/impersonation");
export const users = (cursor?: string) => get<Page<PlatformUser>>("/users", { cursor });
export const inviteUser = (body: { name: string; email: string; role: string }) => post("/users", body);
export const setUserStatus = (id: string, status: "active" | "suspended") => post(`/users/${id}/status`, { status });
/** Providers already answer on the platform prefix; the body carries the company. */
const own = { baseURL: "/api/platform/v1" };
export const providers = async (companyId: string) => (await http.get<Provider[]>("/providers", { ...own, params: { companyId } })).data;
export const saveProvider = async (body: ProviderId & { mode: string; enabled: boolean; credentials?: Record<string, string> }) => void (await http.put("/providers", body, own));
export const testProvider = async ({ companyId, capability, provider }: ProviderId) => (await http.post<{ ok: boolean; mode?: string; error?: string }>("/providers/test", { companyId, capability, provider }, own)).data;
export const providerCalls = async (companyId: string) => (await http.get<ProviderCall[]>("/providers/calls", { ...own, params: { companyId, limit: 20 } })).data;
export const audit = (cursor?: string) => get<Page<AuditRow>>("/audit", { cursor });
export const announcements = () => get<Announcement[]>("/announcements");
export const announce = (body: Omit<Announcement, "id">) => post("/announcements", body);
export const removeAnnouncement = (id: string) => del(`/announcements/${id}`);
export const queues = () => get<QueueStats>("/health/queues");
/** Root endpoints of the API, rewritten in next.config.ts. A failing check is data here, not an error. */
export const probe = async (path: "health" | "ready") => (await http.get<{ status: string; details?: Record<string, { status: string }> }>(`/${path}`, { baseURL: "/api", validateStatus: (s) => s === 200 || s === 503 })).data;
