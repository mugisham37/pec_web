import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationPrefsPage } from "@/components/sections/profile/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default function Page() {
  return (
    <Suspense>
      <NotificationPrefsPage />
    </Suspense>
  );
}
