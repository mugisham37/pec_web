import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { SalesPipeline } from "@/components/sections/real-estate/sales";

export const metadata: Metadata = { title: "Sales" };

/** S18 sales pipeline (?view=pipeline|list, ?deal= quick view, ?new=1). */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <SalesPipeline />
      </Suspense>
    </RequirePermission>
  );
}
