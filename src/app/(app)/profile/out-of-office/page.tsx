import type { Metadata } from "next";
import { Suspense } from "react";
import { OutOfOfficePage } from "@/components/sections/profile/out-of-office";

export const metadata: Metadata = { title: "Out of office" };

export default function Page() {
  return (
    <Suspense>
      <OutOfOfficePage />
    </Suspense>
  );
}
