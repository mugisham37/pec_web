import type { Metadata } from "next";
import { Suspense } from "react";
import { MyWorkPage } from "@/components/sections/home/my-work";

export const metadata: Metadata = { title: "My work" };

/** S06 My work (S05 welcome opens on ?welcome=1). */
export default function HomePage() {
  return (
    <Suspense>
      <MyWorkPage />
    </Suspense>
  );
}
