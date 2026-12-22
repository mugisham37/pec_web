import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { DealDetail } from "@/components/sections/real-estate/sales";

export const metadata: Metadata = { title: "Sale" };

async function Body({ params }: { params: Promise<{ dealRef: string }> }) {
  const { dealRef } = await params;
  return <DealDetail dealRef={decodeURIComponent(dealRef)} />;
}

/** S18 deal page: stage actions with guards, buyer payments, commission. */
export default function Page(props: PageProps<"/real-estate/sales/[dealRef]">) {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
