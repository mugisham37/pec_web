import { Suspense } from "react";
import { PayrollRun } from "@/components/sections/shared-v2/payroll";

export default function Page() {
  return (
    <Suspense>
      <PayrollRun />
    </Suspense>
  );
}
