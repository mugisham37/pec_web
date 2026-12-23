import { Suspense } from "react";
import { SupportDesk } from "@/components/sections/shared-v2/support";

export default function Page() {
  return (
    <Suspense>
      <SupportDesk />
    </Suspense>
  );
}
