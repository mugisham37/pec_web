import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { PropertiesList } from "@/components/sections/real-estate/properties-list";

export const metadata: Metadata = { title: "Properties" };

/** S09 properties list; tabs, filters, sort, view and page live in the URL. */
export default function PropertiesPage() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <PropertiesList />
      </Suspense>
    </RequirePermission>
  );
}
