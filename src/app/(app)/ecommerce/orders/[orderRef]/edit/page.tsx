import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { OrderDraftForm } from "@/components/sections/ecommerce/new-order";

export const metadata: Metadata = { title: "New order" };

async function Body({ params }: { params: Promise<{ orderRef: string }> }) {
  const { orderRef } = await params;
  return <OrderDraftForm orderRef={decodeURIComponent(orderRef)} />;
}

/** S28 draft order (autosaves). */
export default function Page(props: PageProps<"/ecommerce/orders/[orderRef]/edit">) {
  return (
    <RequirePermission module="ecommerce" action="create">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
