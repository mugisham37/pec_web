import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { OrderReceiptPage } from "@/components/sections/events/box-office";

export const metadata: Metadata = { title: "Ticket receipt" };

async function Body({ params }: { params: Promise<{ orderRef: string }> }) {
  const { orderRef } = await params;
  return <OrderReceiptPage orderRef={decodeURIComponent(orderRef)} />;
}

export default function Page(props: PageProps<"/events/sell/receipt/[orderRef]">) {
  return (
    <RequirePermission module="events">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
