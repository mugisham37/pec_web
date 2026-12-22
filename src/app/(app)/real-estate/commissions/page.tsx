import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { CommissionsPage } from "@/components/sections/real-estate/commissions";

export const metadata: Metadata = { title: "Commissions" };

/** S16 commissions (?period=&range=&tab=&months=). */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <CommissionsPage />
      </Suspense>
    </RequirePermission>
  );
}
