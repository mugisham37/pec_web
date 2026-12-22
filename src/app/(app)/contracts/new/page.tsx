import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { NewContractPage } from "@/components/sections/compliance/contracts";

export const metadata: Metadata = { title: "New contract" };

export default function Page() {
  return (
    <RequirePermission module="contracts" action="create">
      <NewContractPage />
    </RequirePermission>
  );
}
