import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { RolesPage } from "@/components/sections/admin/roles";

export const metadata: Metadata = { title: "Roles & permissions" };

/** S55 roles & permissions matrix. */
export default function Page() {
  return (
    <RequirePermission module="users">
      <Suspense>
        <RolesPage />
      </Suspense>
    </RequirePermission>
  );
}
