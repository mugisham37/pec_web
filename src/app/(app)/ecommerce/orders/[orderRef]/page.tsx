import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { OrderPage } from "@/components/sections/ecommerce/orders";

export const metadata: Metadata = { title: "Order" };

async function Body({ params }: { params: Promise<{ orderRef: string }> }) {
  const { orderRef } = await params;
  return <OrderPage orderRef={decodeURIComponent(orderRef)} />;
}

/** S27 order page (phone, deep links). */
export default function Page(props: PageProps<"/ecommerce/orders/[orderRef]">) {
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
