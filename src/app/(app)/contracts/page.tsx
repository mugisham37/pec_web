import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ContractsRegister } from "@/components/sections/compliance/contracts";

export const metadata: Metadata = { title: "Contracts" };

/** S50 contracts register (?type&status&dept&owner&q&page). */
export default function Page() {
  return (
    <RequirePermission module="contracts">
      <Suspense>
        <ContractsRegister />
      </Suspense>
    </RequirePermission>
  );
}
