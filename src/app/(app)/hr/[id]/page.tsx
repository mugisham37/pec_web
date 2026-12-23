import { Suspense } from "react";
import { StaffPage } from "@/components/sections/shared-v2/hr";

export default function Page() {
  return (
    <Suspense>
      <StaffPage />
    </Suspense>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
