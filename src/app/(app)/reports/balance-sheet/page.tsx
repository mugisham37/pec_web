import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { BalanceSheetPage } from "@/components/sections/finance/statements";

export const metadata: Metadata = { title: "Balance sheet" };

/** Q3 Balance sheet viewer (?period=YYYY-MM). */
export default function Page() {
  return (
    <RequirePermission module="reports">
      <Suspense>
        <BalanceSheetPage />
      </Suspense>
    </RequirePermission>
  );
}
