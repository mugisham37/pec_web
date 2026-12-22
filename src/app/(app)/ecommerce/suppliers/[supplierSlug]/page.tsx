import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { SupplierDetail } from "@/components/sections/ecommerce/parties";

export const metadata: Metadata = { title: "Supplier" };

async function Body({ params }: { params: Promise<{ supplierSlug: string }> }) {
  const { supplierSlug } = await params;
  return <SupplierDetail slug={decodeURIComponent(supplierSlug)} />;
}

/** Supplier detail. */
export default function Page(props: PageProps<"/ecommerce/suppliers/[supplierSlug]">) {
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
