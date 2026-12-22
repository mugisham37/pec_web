import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { EcommerceOverview } from "@/components/sections/ecommerce/overview";

export const metadata: Metadata = { title: "E-commerce" };

/** S26 e-commerce overview (?period=&date=&from=&to=&deliveries=). */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <EcommerceOverview />
      </Suspense>
    </RequirePermission>
  );
}
