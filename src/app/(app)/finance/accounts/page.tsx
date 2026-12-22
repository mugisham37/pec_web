import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { AccountsPage } from "@/components/sections/finance/accounts";

export const metadata: Metadata = { title: "Accounts" };

/** S42 accounts (?account=&transfer=1&from=&add=1). */
export default function Page() {
  return (
    <RequirePermission module="accounts">
      <Suspense>
        <AccountsPage />
      </Suspense>
    </RequirePermission>
  );
}
