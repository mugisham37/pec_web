import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { UsersPage } from "@/components/sections/admin/users";

export const metadata: Metadata = { title: "Users" };

/** S54 users. */
export default function Page() {
  return (
    <RequirePermission module="users">
      <Suspense>
        <UsersPage />
      </Suspense>
    </RequirePermission>
  );
}
