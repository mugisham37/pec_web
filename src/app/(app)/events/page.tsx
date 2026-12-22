import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { EventsOverview } from "@/components/sections/events/overview";

export const metadata: Metadata = { title: "Events" };

/** S19 events overview; period, chart and tab live in the URL. */
export default function Page() {
  return (
    <RequirePermission module="events">
      <Suspense>
        <EventsOverview />
      </Suspense>
    </RequirePermission>
  );
}
