import type { Metadata } from "next";
import { Suspense } from "react";
import { LeaseDetail } from "@/components/sections/real-estate/lease-detail";

export const metadata: Metadata = { title: "Lease" };

async function Body({ params }: { params: Promise<{ leaseRef: string }> }) {
  const { leaseRef } = await params;
  return <LeaseDetail leaseRef={decodeURIComponent(leaseRef)} />;
}

export default function Page(props: PageProps<"/real-estate/leases/[leaseRef]">) {
  return (
    <Suspense>
      <Body params={props.params} />
    </Suspense>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
