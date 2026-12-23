import { Suspense } from "react";
import { PartyRecord } from "@/components/sections/shared-v2/people";

export default function Page() {
  return (
    <Suspense>
      <PartyRecord />
    </Suspense>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
