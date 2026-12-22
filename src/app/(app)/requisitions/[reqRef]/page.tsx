import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { RequisitionPage } from "@/components/sections/operations/requisitions-list";

export const metadata: Metadata = { title: "Requisition" };

async function Body({ params }: { params: Promise<{ reqRef: string }> }) {
  const { reqRef } = await params;
  return <RequisitionPage reqRef={decodeURIComponent(reqRef)} />;
}

/** S33 full requisition page (deep links, phone). */
export default function Page(props: PageProps<"/requisitions/[reqRef]">) {
  return (
    <RequirePermission module="requisitions">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
