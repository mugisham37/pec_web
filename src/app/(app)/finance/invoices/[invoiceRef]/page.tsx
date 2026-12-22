import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { InvoicePage } from "@/components/sections/finance/invoices";

export const metadata: Metadata = { title: "Invoice" };

async function Body({ params }: { params: Promise<{ invoiceRef: string }> }) {
  const { invoiceRef } = await params;
  return <InvoicePage invoiceRef={decodeURIComponent(invoiceRef)} />;
}

/** Invoice view (drafts open the editor). */
export default function Page(props: PageProps<"/finance/invoices/[invoiceRef]">) {
  return (
    <RequirePermission module="invoices">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
