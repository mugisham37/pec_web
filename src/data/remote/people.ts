/** Server implementation of `data/contracts/people.ts`. See docs/integration-B0.md. */
import type { Notification, Role, User } from "../../domain/people.ts";
import { normalizeRwPhone } from "../../lib/momo.ts";
import type * as contract from "../contracts/people.ts";
import { needsDepartment } from "../rules/people.ts";
import type { Got } from "../http/api-types.ts";
import { http, type PageParams } from "../http/client.ts";
import { all, clean } from "./pages.ts";

export { inviteErrors, commentOf, INVITE_DAYS, needsDepartment, inviteExpiry } from "../rules/people.ts";

type UserView = object & { id: string; approvalLimit: string | null; version: number };
/** Last version seen per user, sent as If-Match so two admins don't overwrite each other. */
const versions = new Map<string, number>();
export function toUser(u: UserView): User {
  versions.set(u.id, u.version);
  const row = clean<User & { approvalLimit?: string | number }>(u);
  return { ...row, phone: row.phone ?? "", title: row.title ?? "", approvalLimit: row.approvalLimit === undefined ? undefined : Number(row.approvalLimit) };
}
const userPath = (id: string) => `/users/${encodeURIComponent(id)}`;

export const listUsers = async (params?: { role?: string }) => (await all<UserView>("/users", params)).map(toUser);

export type UserPageParams = PageParams & { q?: string; role?: string; department?: string; status?: string; slug?: string };
/** `counts` (per status, under the other filters) comes with the first page only. */
export async function pageUsers(params: UserPageParams) {
  const { data } = await http.get<Got<"/api/v1/users">>("/users", { params });
  return { items: data.items.map((u) => toUser(u as unknown as UserView)), nextCursor: data.nextCursor ?? null, counts: data.counts };
}

const roleVersions = new Map<string, number>();

export const listRoles: typeof contract.listRoles = async () => {
  const { data } = await http.get<(Omit<Role, "approvalLimit"> & { approvalLimit: string | null; version?: number })[]>("/roles");
  for (const r of data) if (r.version) roleVersions.set(r.id, r.version);
  return data.map((r) => ({
    ...r,
    approvalLimit: r.approvalLimit === null ? null : Number(r.approvalLimit),
    grants: r.grants && Object.keys(r.grants).length ? r.grants : undefined,
  }));
};

export const listNotifications: typeof contract.listNotifications = async () => {
  const tabs = await Promise.all(["inbox", "done"].map((tab) => all<object>("/me/notifications", { tab }, 3)));
  return tabs.flat().map((n) => clean<Notification>(n)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

export const markNotificationsRead: typeof contract.markNotificationsRead = async (ids) => {
  if (ids && !ids.length) return [];
  return (await http.post<{ ids: string[] }>("/me/notifications/read", { ids })).data.ids;
};
export const markNotificationsUnread: typeof contract.markNotificationsUnread = async (ids) => {
  if (ids.length) await http.post("/me/notifications/unread", { ids });
};

export const addComment: typeof contract.addComment = async (entity, _entityRef, text) => {
  await http.post("/comments", { entityType: entity.type, entityId: entity.id, text });
  return text.trim();
};

/** Api mode only: a new authenticator secret to show before `enableTwoStep`. */
export const startTwoStep = async () => (await http.post<{ secret: string; uri: string }>("/me/2fa/setup")).data;
/** Returns the backup codes: the server never shows them again. */
export const enableTwoStep: typeof contract.enableTwoStep = async (code) =>
  (await http.post<{ backupCodes: string[] }>("/me/2fa/enable", { code })).data.backupCodes;

const phoneOf = (raw?: string) => (raw?.trim() ? (normalizeRwPhone(raw) ?? raw.trim()) : undefined);
const member = (input: Parameters<typeof contract.updateUser>[1]) => ({
  role: input.role,
  department: needsDepartment(input.role) ? input.department : undefined,
  managerId: input.managerId || null,
  accessEndsAt: input.role === "auditor" ? input.accessEndsAt : null,
});

export const inviteUser: typeof contract.inviteUser = async (input) =>
  toUser((await http.post<UserView>("/users/invites", { ...member(input), name: input.name.trim(), email: input.email.trim(), phone: phoneOf(input.phone) })).data);

export const updateUser: typeof contract.updateUser = async (id, patch) => {
  const version = versions.get(id);
  const { data } = await http.patch<UserView>(userPath(id), member(patch), { headers: version ? { "If-Match": String(version) } : {} });
  return toUser(data);
};

export const setUserStatus: typeof contract.setUserStatus = async (id, status) =>
  (await http.post<{ previous: User["status"] }>(`${userPath(id)}/status`, { status })).data.previous;

export const resendInvite: typeof contract.resendInvite = async (id) => toUser((await http.post<UserView>(`${userPath(id)}/invite/resend`)).data);

export const revokeInvite: typeof contract.revokeInvite = async (id) => {
  const user = toUser((await http.get<UserView>(userPath(id))).data);
  await http.delete(`${userPath(id)}/invite`);
  return user;
};
export const restoreUser: typeof contract.restoreUser = async (user) => {
  await http.post(`${userPath(user.id)}/invite/restore`);
};

export const saveRoleGrants: typeof contract.saveRoleGrants = async (grants, summary) => {
  await http.put("/roles/grants", { grants, summary, versions: Object.fromEntries(roleVersions) });
};
