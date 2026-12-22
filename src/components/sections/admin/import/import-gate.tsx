"use client";

import type { ReactNode } from "react";
import { AccessDenied } from "@/components/auth/access-denied";
import { useSession } from "@/components/auth/session";
import type { ImportType } from "@/domain/index";
import { canImport, IMPORT_MODULE } from "@/domain/import";
import { IMPORT_TYPES } from "@/domain/import-rules";

/**
 * §3: admin, CEO and Finance import every type; department managers their own types.
 * Without `type`: the hub, also open to the auditor (history only).
 */
export function ImportGate({ type, children }: { type?: ImportType; children: ReactNode }) {
  const { user, status } = useSession();
  if (status === "loading") return null;
  const ok = !!user && (type ? canImport(user, type) : user.role === "auditor" || (Object.keys(IMPORT_TYPES) as ImportType[]).some((t) => canImport(user, t)));
  if (ok) return children;
  return (
    <AccessDenied
      module={type ? IMPORT_MODULE[type] : "settings.company"}
      label="data import"
      title={type ? `You can't import ${IMPORT_TYPES[type].label.toLowerCase()}` : "You can't import data"}
      description={type ? `Only admins, Finance and managers of this department can import ${IMPORT_TYPES[type].label.toLowerCase()}.` : "Only admins, Finance and department managers can import."}
    />
  );
}
