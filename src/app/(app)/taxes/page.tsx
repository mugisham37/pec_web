import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { TaxesHub } from "@/components/sections/compliance/taxes";

export const metadata: Metadata = { title: "Taxes" };

/** S48 taxes hub (?year&type&q&due&cal&month). */
export default function Page() {
  return (
    <RequirePermission module="taxes">
      <Suspense>
        <TaxesHub />
      </Suspense>
    </RequirePermission>
  );
}
