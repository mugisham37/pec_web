import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { CommissionReport } from "@/components/sections/real-estate/commissions";

export const metadata: Metadata = { title: "Commission report" };

/** S16 monthly commission report (?period=&range=), printable. */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <CommissionReport />
      </Suspense>
    </RequirePermission>
  );
}
