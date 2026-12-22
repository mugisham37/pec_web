import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileSecurity } from "@/components/sections/profile/security";

export const metadata: Metadata = { title: "Profile & security" };

export default function Page() {
  return (
    <Suspense>
      <ProfileSecurity />
    </Suspense>
  );
}
