import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { EventsList } from "@/components/sections/events/events-list";

export const metadata: Metadata = { title: "Events" };

/** S20 events list: ?status=&view=grid|list|calendar. */
export default function Page() {
  return (
    <RequirePermission module="events">
      <Suspense>
        <EventsList />
      </Suspense>
    </RequirePermission>
  );
}
