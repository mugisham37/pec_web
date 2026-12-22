import type { Metadata } from "next";
import { ImportGate } from "@/components/sections/admin/import/import-gate";
import { ImportHub } from "@/components/sections/admin/import/import-hub";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";

export const metadata: Metadata = { title: "Import data" };

/** S60 import hub: types the user may import + history. */
export default function Page() {
  return (
    <AdminSettingsLayout>
      <ImportGate>
        <ImportHub />
      </ImportGate>
    </AdminSettingsLayout>
  );
}
