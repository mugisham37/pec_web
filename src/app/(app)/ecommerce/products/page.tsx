import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ProductsList } from "@/components/sections/ecommerce/products";

export const metadata: Metadata = { title: "Products" };

/** S29 products (?cat=, ?view=grid|table, ?page=, ?product= panel, ?new=1). */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <ProductsList />
      </Suspense>
    </RequirePermission>
  );
}
