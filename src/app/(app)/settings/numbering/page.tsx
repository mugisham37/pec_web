import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { NumberingPage } from "@/components/sections/admin/numbering";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";

export const metadata: Metadata = { title: "Document numbering" };

/** S57-b document numbering. */
export default function Page() {
  return (
    <AdminSettingsLayout>
      <RequirePermission module="settings.company">
        <NumberingPage />
      </RequirePermission>
    </AdminSettingsLayout>
  );
}
