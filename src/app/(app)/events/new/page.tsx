import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { EventSetupRoute } from "@/components/sections/events/setup";

export const metadata: Metadata = { title: "Create an event" };

/** S21 step 1 before a draft exists; Continue creates it and moves to /events/[slug]/setup/tickets. */
export default function Page() {
  return (
    <RequirePermission module="events" action="create">
      <EventSetupRoute step="basics" />
    </RequirePermission>
  );
}
