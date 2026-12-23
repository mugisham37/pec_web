import { Suspense } from "react";
import { HrPage } from "@/components/sections/shared-v2/hr";

export default function Page() {
  return (
    <Suspense>
      <HrPage />
    </Suspense>
  );
}
