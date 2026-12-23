import { Suspense } from "react";
import { Trends } from "@/components/sections/shared-v2/trends";

export default function Page() {
  return (
    <Suspense>
      <Trends />
    </Suspense>
  );
}
