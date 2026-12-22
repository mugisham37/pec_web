import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { TaxSettingsPage } from "@/components/sections/admin/tax-settings";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";

export const metadata: Metadata = { title: "Taxes" };

/** S61-a tax settings. */
export default function Page() {
  return (
    <AdminSettingsLayout>
      <RequirePermission module="settings.taxes">
        <TaxSettingsPage />
      </RequirePermission>
    </AdminSettingsLayout>
  );
}
