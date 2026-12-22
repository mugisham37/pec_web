import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { TicketPage } from "@/components/sections/real-estate/maintenance";

export const metadata: Metadata = { title: "Maintenance ticket" };

async function Body({ params }: { params: Promise<{ ticketRef: string }> }) {
  const { ticketRef } = await params;
  return <TicketPage ticketRef={decodeURIComponent(ticketRef)} />;
}

/** S17 ticket page (phone, deep links). */
export default function Page(props: PageProps<"/real-estate/maintenance/[ticketRef]">) {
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
