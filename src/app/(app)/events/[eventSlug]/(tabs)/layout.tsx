import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { EventDetailShell } from "@/components/sections/events/event-detail";

async function Shell({ params, children }: { params: Promise<{ eventSlug: string }>; children: React.ReactNode }) {
  const { eventSlug } = await params;
  return <EventDetailShell slug={eventSlug}>{children}</EventDetailShell>;
}

/** S22 event page: header + route tabs. */
export default function EventLayout(props: LayoutProps<"/events/[eventSlug]">) {
  return (
    <RequirePermission module="events">
      <Suspense>
        <Shell params={props.params}>{props.children}</Shell>
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
