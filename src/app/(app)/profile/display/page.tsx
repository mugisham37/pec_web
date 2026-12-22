import type { Metadata } from "next";
import { Suspense } from "react";
import { DisplayPrefsPage } from "@/components/sections/profile/display";

export const metadata: Metadata = { title: "Display" };

export default function Page() {
  return (
    <Suspense>
      <DisplayPrefsPage />
    </Suspense>
  );
}
