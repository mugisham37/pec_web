import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { TenantDetail } from "@/components/sections/real-estate/tenant-detail";

export const metadata: Metadata = { title: "Tenant" };

async function Body({ params }: { params: Promise<{ tenantSlug: string }> }) {
  const { tenantSlug } = await params;
  return <TenantDetail slug={decodeURIComponent(tenantSlug)} />;
}

/** S14 tenant page: leases (renew / end / pay), payments, activity. */
export default function Page(props: PageProps<"/real-estate/tenants/[tenantSlug]">) {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
