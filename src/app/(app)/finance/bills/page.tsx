import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { BillsList } from "@/components/sections/finance/bills";

export const metadata: Metadata = { title: "Bills" };

/** S41 bills (?status=&q=&bill=). */
export default function Page() {
  return (
    <RequirePermission module="invoices">
      <Suspense>
        <BillsList />
      </Suspense>
    </RequirePermission>
  );
}
