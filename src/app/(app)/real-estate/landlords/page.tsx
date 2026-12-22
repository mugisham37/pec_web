import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { LandlordsList } from "@/components/sections/real-estate/landlords";

export const metadata: Metadata = { title: "Landlords" };

/** Landlords list (composed from shared sections; no design). */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <LandlordsList />
      </Suspense>
    </RequirePermission>
  );
}
