import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { TransactionsPage } from "@/components/sections/finance/transactions";

export const metadata: Metadata = { title: "Transactions" };

/** S39 transactions (?view=&from=&to=&account=&dept=&category=&q=&tx=). */
export default function Page() {
  return (
    <RequirePermission module="transactions">
      <Suspense>
        <TransactionsPage />
      </Suspense>
    </RequirePermission>
  );
}
