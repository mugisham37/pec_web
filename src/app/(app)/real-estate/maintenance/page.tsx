import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { MaintenanceBoard } from "@/components/sections/real-estate/maintenance";

export const metadata: Metadata = { title: "Maintenance" };

/** S17 maintenance board (?view=board|list, ?ticket= panel, ?new=1). */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <MaintenanceBoard />
      </Suspense>
    </RequirePermission>
  );
}
