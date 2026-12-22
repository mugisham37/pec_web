import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { NewLeasePage } from "@/components/sections/real-estate/lease-detail";

export const metadata: Metadata = { title: "New lease" };

/** S12 on phone (desktop uses the property SidePanel). */
export default function Page() {
  return (
    <RequirePermission module="real-estate" action="create" ctx={{ department: "real-estate" }}>
      <Suspense>
        <NewLeasePage />
      </Suspense>
    </RequirePermission>
  );
}
