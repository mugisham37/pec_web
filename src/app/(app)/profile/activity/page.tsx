import type { Metadata } from "next";
import { Suspense } from "react";
import { MyActivityPage } from "@/components/sections/profile/activity";

export const metadata: Metadata = { title: "My activity" };

export default function Page() {
  return (
    <Suspense>
      <MyActivityPage />
    </Suspense>
  );
}
