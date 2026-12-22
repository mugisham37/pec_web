import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ShiftSummaryPage } from "@/components/sections/events/box-office";

export const metadata: Metadata = { title: "Shift summary" };

export default function Page() {
  return (
    <RequirePermission module="events" action="sell">
      <Suspense>
        <ShiftSummaryPage />
      </Suspense>
    </RequirePermission>
  );
}
