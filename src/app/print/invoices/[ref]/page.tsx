import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintInvoice } from "@/components/sections/finance/invoices";

export const metadata: Metadata = { title: "Invoice" };

async function Body({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return <PrintInvoice invoiceRef={decodeURIComponent(ref)} />;
}

export default function Page(props: PageProps<"/print/invoices/[ref]">) {
  return (
    <Suspense>
      <Body params={props.params} />
    </Suspense>
  );
}
