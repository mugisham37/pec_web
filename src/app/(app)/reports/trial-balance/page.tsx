import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { TrialBalancePage } from "@/components/sections/finance/statements";

export const metadata: Metadata = { title: "Trial balance" };

/** Q3 Trial balance viewer (?period=YYYY-MM). */
export default function Page() {
  return (
    <RequirePermission module="reports">
      <Suspense>
        <TrialBalancePage />
      </Suspense>
    </RequirePermission>
  );
}
