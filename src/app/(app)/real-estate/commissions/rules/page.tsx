import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { CommissionRulesPage } from "@/components/sections/real-estate/commission-rules";

export const metadata: Metadata = { title: "Commission rates" };

/** Commission rules: landlord defaults + property overrides (finance manager / CEO edit). */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <CommissionRulesPage />
    </RequirePermission>
  );
}
