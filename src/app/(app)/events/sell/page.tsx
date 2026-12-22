import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { SellPage } from "@/components/sections/events/box-office";

export const metadata: Metadata = { title: "Sell tickets" };

/** S23 box office: ?event=&category=&comp=1. */
export default function Page() {
  return (
    <RequirePermission module="events" action="sell">
      <Suspense>
        <SellPage />
      </Suspense>
    </RequirePermission>
  );
}
