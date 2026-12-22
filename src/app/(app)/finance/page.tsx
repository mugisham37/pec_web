import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { FinanceOverview } from "@/components/sections/finance/overview";

export const metadata: Metadata = { title: "Finance" };

/** S38 finance overview (?period=month|quarter|year&date=). */
export default function Page() {
  return (
    <RequirePermission module="transactions">
      <Suspense>
        <FinanceOverview />
      </Suspense>
    </RequirePermission>
  );
}
