import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { RequisitionReceiptsPage } from "@/components/sections/operations/receipts-page";

export const metadata: Metadata = { title: "Receipts" };

async function Body({ params }: { params: Promise<{ reqRef: string }> }) {
  const { reqRef } = await params;
  return <RequisitionReceiptsPage reqRef={decodeURIComponent(reqRef)} />;
}

/** S64 receipts for one paid request (phone-first; dropzone on desktop). */
export default function Page(props: PageProps<"/requisitions/[reqRef]/receipts">) {
  return (
    <RequirePermission module="requisitions">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
