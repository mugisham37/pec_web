import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ProfitLossPage } from "@/components/sections/finance/reports";

export const metadata: Metadata = { title: "Profit & loss" };

/** S46 P&L by department. */
export default function Page() {
  return (
    <RequirePermission module="reports">
      <Suspense>
        <ProfitLossPage />
      </Suspense>
    </RequirePermission>
  );
}
