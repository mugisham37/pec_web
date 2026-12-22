import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { NewPurchaseOrder } from "@/components/sections/ecommerce/purchases";

export const metadata: Metadata = { title: "New purchase order" };

/** S31 new purchase order. */
export default function Page() {
  return (
    <RequirePermission module="ecommerce" action="create">
      <Suspense>
        <NewPurchaseOrder />
      </Suspense>
    </RequirePermission>
  );
}
