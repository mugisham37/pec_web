import { Suspense } from "react";
import { TaxRegisters } from "@/components/sections/shared-v2/registers";

export default function Page() {
  return (
    <Suspense>
      <TaxRegisters />
    </Suspense>
  );
}
