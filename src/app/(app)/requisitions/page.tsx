import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { RequisitionsList } from "@/components/sections/operations/requisitions-list";

export const metadata: Metadata = { title: "Requisitions" };

/** S33 (?scope=mine|department|all, ?status=, ?req= panel). */
export default function Page() {
  return (
    <RequirePermission module="requisitions">
      <Suspense>
        <RequisitionsList />
      </Suspense>
    </RequirePermission>
  );
}
