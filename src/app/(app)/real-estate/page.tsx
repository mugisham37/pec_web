import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { RealEstateOverview } from "@/components/sections/real-estate/overview";

export const metadata: Metadata = { title: "Real Estate" };

/** S08 department overview. Month, chart range and an open unit panel live in the URL. */
export default function RealEstatePage() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <RealEstateOverview />
      </Suspense>
    </RequirePermission>
  );
}
