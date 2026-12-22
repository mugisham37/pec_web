import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { CustomerDetail } from "@/components/sections/ecommerce/parties";

export const metadata: Metadata = { title: "Customer" };

async function Body({ params }: { params: Promise<{ customerSlug: string }> }) {
  const { customerSlug } = await params;
  return <CustomerDetail slug={decodeURIComponent(customerSlug)} />;
}

/** Customer detail. */
export default function Page(props: PageProps<"/ecommerce/customers/[customerSlug]">) {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
