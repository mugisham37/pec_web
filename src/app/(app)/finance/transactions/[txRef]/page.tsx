import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { TransactionPage } from "@/components/sections/finance/transactions";

export const metadata: Metadata = { title: "Transaction" };

async function Body({ params }: { params: Promise<{ txRef: string }> }) {
  const { txRef } = await params;
  return <TransactionPage txRef={decodeURIComponent(txRef)} />;
}

/** S39 transaction as a page (deep link). */
export default function Page(props: PageProps<"/finance/transactions/[txRef]">) {
  return (
    <RequirePermission module="transactions">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
