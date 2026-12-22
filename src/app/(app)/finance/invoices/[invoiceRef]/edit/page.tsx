import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { InvoiceEditor } from "@/components/sections/finance/invoices";

export const metadata: Metadata = { title: "Edit invoice" };

async function Body({ params }: { params: Promise<{ invoiceRef: string }> }) {
  const { invoiceRef } = await params;
  return <InvoiceEditor invoiceRef={decodeURIComponent(invoiceRef)} />;
}

/** S40 invoice editor with live preview. */
export default function Page(props: PageProps<"/finance/invoices/[invoiceRef]/edit">) {
  return (
    <RequirePermission module="invoices">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
