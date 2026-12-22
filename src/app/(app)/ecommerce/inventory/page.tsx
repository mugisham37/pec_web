import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { InventoryPage } from "@/components/sections/ecommerce/inventory";

export const metadata: Metadata = { title: "Inventory" };

/** S30 inventory (?tab=all|low|out|overstock|movements). */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <InventoryPage />
      </Suspense>
    </RequirePermission>
  );
}
