import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ApprovalsInbox } from "@/components/sections/operations/approvals-inbox";

export const metadata: Metadata = { title: "Approvals" };

/** S36 inbox (?type=for-me|requisitions|payouts|purchases|refunds|stock|decided|all). */
export default function Page() {
  return (
    <RequirePermission module="approvals">
      <Suspense>
        <ApprovalsInbox />
      </Suspense>
    </RequirePermission>
  );
}
