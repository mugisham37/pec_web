import { nowIso } from "../clock.ts";
import { getDb, mutate } from "../db.ts";
import type { DepartmentId } from "../../domain/common.ts";
import {
  MODULE_LABELS,
  moduleDepartment,
  moduleOwnerRole,
  type Module,
} from "../../domain/permissions.ts";
import { ApiError, actor, newId, request } from "./client.ts";

/** Who grants access to a module: the owner role's active holder (same department for operating modules). */
export function accessOwner(module: Module) {
  const role = moduleOwnerRole(module);
  const dept = moduleDepartment(module);
  return getDb().users.find(
    (u) =>
      u.role === role &&
      u.status === "active" &&
      (!dept || u.department === dept),
  );
}

/** Last "Ask for access" by the signed-in user for this module (from the owner's inbox). */
export function lastAccessRequest(
  userSlug: string,
  module: Module,
): string | undefined {
  const tag = `/settings/users?edit=${userSlug}&module=${module}`;
  return getDb()
    .notifications.filter((n) => n.href === tag)
    .map((n) => n.createdAt)
    .sort()
    .at(-1);
}

/** S62 "Ask for access": notifies the module owner with the user's message. One per module per hour. */
export const requestAccess = (module: Module, message: string) =>
  request(() => {
    const me = actor();
    const owner = accessOwner(module);
    if (!owner)
      throw new ApiError(
        "No one can grant this right now. Ask your system admin.",
      );
    const last = lastAccessRequest(me.slug, module);
    if (last && Date.parse(nowIso()) - Date.parse(last) < 3_600_000)
      throw new ApiError("You already asked in the last hour.");
    const dept = moduleDepartment(module);
    const text = message.trim();
    if (!text) throw new ApiError("Write a short message.");
    mutate((d) => ({
      notifications: [
        ...d.notifications,
        {
          id: newId("ntf"),
          createdAt: nowIso(),
          userId: owner.id,
          type: "system" as const,
          module: (dept ??
            (module === "users" ||
            module.startsWith("settings") ||
            module === "audit-log"
              ? "admin"
              : "finance")) as DepartmentId,
          title: `${me.name} asked for access to ${MODULE_LABELS[module]}`,
          body: text,
          href: `/settings/users?edit=${me.slug}&module=${module}`,
        },
      ],
    }));
    return owner;
  });
