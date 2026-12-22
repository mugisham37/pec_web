import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReportsGallery } from "@/components/sections/finance/reports";

export const metadata: Metadata = { title: "Reports" };

/** S45 reports gallery. */
export default function Page() {
  return (
    <RequirePermission module="reports">
      <Suspense>
        <ReportsGallery />
      </Suspense>
    </RequirePermission>
  );
}
