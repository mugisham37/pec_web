import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { PropertyWizardRoute } from "@/components/sections/real-estate/property-wizard";

export const metadata: Metadata = { title: "Add a property" };

/** S10 add-property wizard (?step=&draft=). */
export default function NewPropertyPage() {
  return (
    <RequirePermission module="real-estate" action="create" ctx={{ department: "real-estate" }}>
      <Suspense>
        <PropertyWizardRoute />
      </Suspense>
    </RequirePermission>
  );
}
