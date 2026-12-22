import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { AuditLogPage } from "@/components/sections/records/audit-log";

export const metadata: Metadata = { title: "Audit log" };

/** S56 audit log (?range, person, module, action, risk, q, view, event). Own-scope roles see "My activity". */
export default function Page() {
  return (
    <RequirePermission module="audit-log">
      <Suspense>
        <AuditLogPage />
      </Suspense>
    </RequirePermission>
  );
}
