import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintTickets } from "@/components/sections/events/box-office";

export const metadata: Metadata = { title: "Tickets" };

async function Body({ params }: { params: Promise<{ orderRef: string }> }) {
  const { orderRef } = await params;
  return <PrintTickets orderRef={decodeURIComponent(orderRef)} />;
}

export default function Page(props: PageProps<"/print/tickets/[orderRef]">) {
  return (
    <Suspense>
      <Body params={props.params} />
    </Suspense>
  );
}
