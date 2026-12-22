import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReconciliationWorkspace } from "@/components/sections/finance/reconciliation";

export const metadata: Metadata = { title: "Reconcile" };

async function Body({ params }: { params: Promise<{ accountSlug: string; period: string }> }) {
  const { accountSlug, period } = await params;
  return <ReconciliationWorkspace accountSlug={decodeURIComponent(accountSlug)} period={period} />;
}

/** S43 reconciliation workspace. */
export default function Page(props: PageProps<"/finance/reconciliation/[accountSlug]/[period]">) {
  return (
    <RequirePermission module="reconciliation">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
