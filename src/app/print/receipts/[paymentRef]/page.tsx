import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintReceipt } from "@/components/sections/real-estate/receipt";

export const metadata: Metadata = { title: "Receipt" };

async function Body({ params }: { params: Promise<{ paymentRef: string }> }) {
  const { paymentRef } = await params;
  return <PrintReceipt paymentRef={decodeURIComponent(paymentRef)} />;
}

export default function Page(props: PageProps<"/print/receipts/[paymentRef]">) {
  return (
    <Suspense>
      <Body params={props.params} />
    </Suspense>
  );
}
