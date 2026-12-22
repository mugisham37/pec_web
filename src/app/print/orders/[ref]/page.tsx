import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintOrder } from "@/components/sections/ecommerce/orders";

export const metadata: Metadata = { title: "Order receipt" };

async function Body({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return <PrintOrder orderRef={decodeURIComponent(ref)} />;
}

export default function Page(props: PageProps<"/print/orders/[ref]">) {
  return (
    <Suspense>
      <Body params={props.params} />
    </Suspense>
  );
}
