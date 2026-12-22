import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { TenantsList } from "@/components/sections/real-estate/tenants-list";

export const metadata: Metadata = { title: "Tenants & leases" };

/** S14 tenants and leases (?tab=&q=&property=&sort=, ?renew= / ?end= panels). */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <TenantsList />
      </Suspense>
    </RequirePermission>
  );
}
