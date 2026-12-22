import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReturnsList } from "@/components/sections/ecommerce/returns";

export const metadata: Metadata = { title: "Returns" };

/** S32 returns (?status=, ?ret= inspect & refund panel, ?new=ORD-… new return). */
export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <ReturnsList />
      </Suspense>
    </RequirePermission>
  );
}
