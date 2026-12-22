import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ProductPage } from "@/components/sections/ecommerce/products";

export const metadata: Metadata = { title: "Product" };

async function Body({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  return <ProductPage sku={decodeURIComponent(sku)} />;
}

/** S29 product page (phone, deep links). */
export default function Page(props: PageProps<"/ecommerce/products/[sku]">) {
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
