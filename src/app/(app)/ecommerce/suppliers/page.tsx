import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { SuppliersList } from "@/components/sections/ecommerce/parties";

export const metadata: Metadata = { title: "Suppliers" };

/** Suppliers list. */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <SuppliersList />
      </Suspense>
    </RequirePermission>
  );
}
