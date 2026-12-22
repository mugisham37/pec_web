import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { RequisitionDraftForm } from "@/components/sections/operations/request-funds";

export const metadata: Metadata = { title: "Request funds" };

async function Body({ params }: { params: Promise<{ reqRef: string }> }) {
  const { reqRef } = await params;
  return <RequisitionDraftForm reqRef={decodeURIComponent(reqRef)} />;
}

/** S34 draft request (autosaves; ?step= on phones). */
export default function Page(props: PageProps<"/requisitions/[reqRef]/edit">) {
  return (
    <RequirePermission module="requisitions" action="create">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
