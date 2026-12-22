import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { CompanyProfile } from "@/components/sections/admin/company-profile";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";

export const metadata: Metadata = { title: "Company profile" };

/** S57 company profile. */
export default function Page() {
  return (
    <AdminSettingsLayout>
      <RequirePermission module="settings.company">
        <CompanyProfile />
      </RequirePermission>
    </AdminSettingsLayout>
  );
}
