import type { Metadata } from "next";
import { Suspense } from "react";
import { ReceiptPage } from "@/components/sections/real-estate/receipt";

export const metadata: Metadata = { title: "Receipt" };

async function Body({ params }: { params: Promise<{ paymentRef: string }> }) {
  const { paymentRef } = await params;
  return <ReceiptPage paymentRef={decodeURIComponent(paymentRef)} />;
}

export default function Page(props: PageProps<"/real-estate/rent/payments/[paymentRef]">) {
  return (
    <Suspense>
      <Body params={props.params} />
    </Suspense>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
