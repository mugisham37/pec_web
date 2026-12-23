import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { VenuesPage } from "@/components/sections/events/venues";

export const metadata: Metadata = { title: "Venues and layouts" };

export default function Page() {
  return (
    <RequirePermission module="events">
      <VenuesPage />
    </RequirePermission>
  );
}
