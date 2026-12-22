import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { NewInvoiceStart } from "@/components/sections/finance/invoices";

export const metadata: Metadata = { title: "New invoice" };

/** S40: creates a draft and moves to its edit URL. */
export default function Page() {
  return (
    <RequirePermission module="invoices">
      <Suspense>
        <NewInvoiceStart />
      </Suspense>
    </RequirePermission>
  );
}
