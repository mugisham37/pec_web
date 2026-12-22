import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReconciliationList } from "@/components/sections/finance/reconciliation";

export const metadata: Metadata = { title: "Reconciliation" };

/** S43 reconciliation list. */
export default function Page() {
  return (
    <RequirePermission module="reconciliation">
      <Suspense>
        <ReconciliationList />
      </Suspense>
    </RequirePermission>
  );
}
