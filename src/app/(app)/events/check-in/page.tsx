import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { CheckInPicker } from "@/components/sections/events/check-in";

export const metadata: Metadata = { title: "Check-in" };

export default function Page() {
  return (
    <RequirePermission module="events" action="check-in">
      <Suspense>
        <CheckInPicker />
      </Suspense>
    </RequirePermission>
  );
}
