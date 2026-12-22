import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { InvoicesList } from "@/components/sections/finance/invoices";

export const metadata: Metadata = { title: "Invoices" };

/** S40 parent list (?status=&q=). */
export default function Page() {
  return (
    <RequirePermission module="invoices">
      <Suspense>
        <InvoicesList />
      </Suspense>
    </RequirePermission>
  );
}
