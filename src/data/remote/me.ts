import type { User } from "../../domain/people.ts";
import { setRoleSource, type RoleGrants } from "../../domain/permissions.ts";
import { http } from "../http/client.ts";

export type Me = {
  user: Omit<User, "managerId" | "createdAt" | "status" | "mfa" | "phone" | "title" | "department" | "approvalLimit" | "accessEndsAt"> & {
    phone: string | null;
    title: string | null;
    department: User["department"] | null;
    approvalLimit: number | string | null;
    accessEndsAt: string | null;
    twoStepEnabled: boolean;
  };
  manager: { id: string; name: string; role: User["role"] } | null;
  /** Effective grant per module; null for platform users, who have no screens here. */
  permissions: RoleGrants | null;
  impersonating?: { readOnly: boolean };
};

/** Set by the last `loadMe`: the platform user's open support session, if this is one. */
export let impersonating: { readOnly: boolean } | undefined;

/** `GET /me` (also refreshes the CSRF cookie). Server permissions replace the default matrix for this role. */
export async function loadMe(): Promise<User | null> {
  const { data } = await http.get<Me>("/me");
  const { user, permissions } = data;
  impersonating = data.impersonating;
  if (!permissions) return null;
  setRoleSource(() => [{ id: user.role, grants: permissions }]);
  return {
    ...user,
    createdAt: "",
    status: "active",
    mfa: user.twoStepEnabled,
    phone: user.phone ?? "",
    title: user.title ?? "",
    department: user.department ?? undefined,
    managerId: data.manager?.id,
    approvalLimit: user.approvalLimit === null ? undefined : Number(user.approvalLimit),
    accessEndsAt: user.accessEndsAt ?? undefined,
  };
}
