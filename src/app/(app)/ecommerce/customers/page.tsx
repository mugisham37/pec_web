import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { CustomersList } from "@/components/sections/ecommerce/parties";

export const metadata: Metadata = { title: "Customers" };

/** Customers list (?q=, ?new=1). */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <CustomersList />
      </Suspense>
    </RequirePermission>
  );
}
