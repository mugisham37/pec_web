import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReconcilePage } from "@/components/sections/operations/reconcile";

export const metadata: Metadata = { title: "Receipts" };

async function Body({ params }: { params: Promise<{ reqRef: string }> }) {
  const { reqRef } = await params;
  return <ReconcilePage reqRef={decodeURIComponent(reqRef)} />;
}

/** S35 receipts reconciliation (Finance) and receipt upload (requester). */
export default function Page(props: PageProps<"/requisitions/[reqRef]/reconcile">) {
  return (
    <RequirePermission module="requisitions">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
