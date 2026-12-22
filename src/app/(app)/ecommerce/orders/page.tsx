import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { OrdersList } from "@/components/sections/ecommerce/orders";

export const metadata: Metadata = { title: "Orders" };

/** S27 orders (?status=, ?view=table|board, ?order= panel). */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <OrdersList />
      </Suspense>
    </RequirePermission>
  );
}
