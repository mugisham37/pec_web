import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { NewRequisitionStart } from "@/components/sections/operations/request-funds";

export const metadata: Metadata = { title: "Request funds" };

/** S34: creates a draft (?linked=event:slug) and redirects to /requisitions/[ref]/edit. */
export default function Page() {
  return (
    <RequirePermission module="requisitions" action="create">
      <Suspense>
        <NewRequisitionStart />
      </Suspense>
    </RequirePermission>
  );
}
