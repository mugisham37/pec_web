import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { PurchasesList } from "@/components/sections/ecommerce/purchases";

export const metadata: Metadata = { title: "Purchases" };

/** S31 purchases (?status=, ?view=orders|bills, ?po= panel). */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <PurchasesList />
      </Suspense>
    </RequirePermission>
  );
}
