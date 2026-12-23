/** Server implementation of `data/contracts/profile.ts`. See docs/integration-B0.md. */
import type { AuditEvent, Session, User } from "../../domain/people.ts";
import type { UserPreferences } from "../../domain/settings.ts";
import { ROLE_LABELS } from "../../domain/people.ts";
import type * as contract from "../contracts/profile.ts";
import { http } from "../http/client.ts";
import type { Me } from "./me.ts";
import { all, clean } from "./pages.ts";

// These read only the slice passed in (see `loadMine`).
export { preferencesOf, detailsErrors, newPasswordError, mySessions, startPages, delegateChoices, myActivity, backupCodesLeft } from "../rules/profile.ts";

type Prefs = Pick<UserPreferences, "notifications" | "digest" | "display"> & {
  quietHours: UserPreferences["quietHours"] | null;
  outOfOffice: UserPreferences["outOfOffice"] | null;
};
type Security = { backupCodesLeft: number; passwordChangedAt: string | null };
type MeFull = Me & { preferences: Prefs };

const getMe = async () => (await http.get<MeFull>("/me")).data;
const toPrefs = (userId: string, p: Prefs, security?: Security): UserPreferences => ({
  id: userId,
  userId,
  updatedAt: "",
  notifications: p.notifications,
  digest: p.digest,
  quietHours: p.quietHours ?? undefined,
  display: p.display,
  outOfOffice: p.outOfOffice ?? undefined,
  // Codes are hashed on the server; only the count is known.
  security: security && { passwordChangedAt: security.passwordChangedAt ?? undefined, backupCodes: Array<string>(security.backupCodesLeft).fill("") },
});
const savedPrefs = async (p: Prefs) => toPrefs((await getMe()).user.id, p);

export const getMyPreferences: typeof contract.getMyPreferences = async () => {
  const [me, security] = await Promise.all([getMe(), http.get<Security>("/me/security")]);
  return toPrefs(me.user.id, me.preferences, security.data);
};

export const updateMyDetails: typeof contract.updateMyDetails = async (input) =>
  (await http.patch<User>("/me", { name: input.name.trim(), phone: input.phone.trim() })).data;

export const changePassword: typeof contract.changePassword = async (current, next) =>
  (await http.post<{ signedOut: number }>("/me/password", { current, next })).data.signedOut;

/** New codes when `regenerate`; otherwise nothing to show (they are stored hashed). */
export const revealBackupCodes: typeof contract.revealBackupCodes = async (otp, regenerate = false) =>
  (await http.post<{ codes?: string[] }>("/me/2fa/backup-codes", { otp: otp.trim(), regenerate })).data.codes ?? [];

type SessionRow = Omit<Session, "userId" | "place">;
const sessionsOf = async (userId: string) =>
  (await http.get<{ items: SessionRow[] }>("/me/sessions")).data.items.map((s): Session => ({
    ...s,
    userId,
    device: s.device ?? "Unknown device",
    browser: s.browser ?? "",
    os: s.os ?? "",
    ip: s.ip ?? "",
    place: "",
  }));
export const listMySessions: typeof contract.listMySessions = async () => sessionsOf((await getMe()).user.id);

export const signOutSession: typeof contract.signOutSession = async (id) => {
  const session = (await listMySessions()).find((s) => s.id === id);
  await http.delete(`/me/sessions/${encodeURIComponent(id)}`);
  return session!;
};
export const signOutOtherSessions: typeof contract.signOutOtherSessions = async () =>
  (await http.post<{ count: number }>("/me/sessions/revoke-others")).data.count;
export const untrustSession: typeof contract.untrustSession = async (id) => {
  await http.post(`/me/sessions/${encodeURIComponent(id)}/untrust`);
};

export const saveDisplay: typeof contract.saveDisplay = async (input) => savedPrefs((await http.put<Prefs>("/me/preferences/display", input)).data);

export const saveOutOfOffice: typeof contract.saveOutOfOffice = async (input) => {
  if (input) await http.put("/me/out-of-office", input);
  else await http.delete("/me/out-of-office");
};

export const saveNotificationPrefs: typeof contract.saveNotificationPrefs = async (input) =>
  savedPrefs((await http.put<Prefs>("/me/preferences/notifications", input)).data);

/** Api mode only: the server applies the limit and away rules. */
export async function listDelegates(on: string): Promise<contract.DelegateChoice[]> {
  const { data } = await http.get<(Omit<contract.DelegateChoice, "role"> & { role: User["role"] })[]>("/me/delegates", { params: { on } });
  return data.map((d) => ({ ...d, role: ROLE_LABELS[d.role] }));
}

type Activity = { id: string; at: string; actorId: string | null; onBehalfOfId: string | null; action: AuditEvent["action"]; entityType: string; entityId: string; entityRef: string; summary: string; module: string; device: string | null };

/** The slice of the store the profile screens read, for the signed-in user. */
export async function loadMine() {
  const [me, security, activity] = await Promise.all([getMe(), http.get<Security>("/me/security"), all<Activity>("/me/activity", {}, 5)]);
  const id = me.user.id;
  return {
    preferences: [toPrefs(id, me.preferences, security.data)],
    sessions: await sessionsOf(id),
    users: me.manager ? [me.manager as User] : [],
    auditEvents: activity.map((e) =>
      clean<AuditEvent>({ ...e, createdAt: e.at, actorId: e.actorId ?? "system", onBehalfOf: e.onBehalfOfId, entity: { type: e.entityType, id: e.entityId } }),
    ),
  };
}
