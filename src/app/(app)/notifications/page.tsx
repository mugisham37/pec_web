import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { NotificationsPage } from "@/components/sections/records/notifications";

export const metadata: Metadata = { title: "Notifications" };

/** S53 notifications (?tab=unread|all|mentions|done &type=). */
export default function Page() {
  return (
    <RequirePermission module="notifications">
      <Suspense>
        <NotificationsPage />
      </Suspense>
    </RequirePermission>
  );
}
