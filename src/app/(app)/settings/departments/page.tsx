import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { DepartmentsPage } from "@/components/sections/admin/departments";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";

export const metadata: Metadata = { title: "Departments" };

/** S57-a departments. */
export default function Page() {
  return (
    <AdminSettingsLayout>
      <RequirePermission module="settings.company">
        <DepartmentsPage />
      </RequirePermission>
    </AdminSettingsLayout>
  );
}
