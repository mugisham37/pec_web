import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { SetupDone } from "@/components/sections/setup/setup-done";

export const metadata: Metadata = { title: "PEC is ready" };

export default function Page() {
  return (
    <RequirePermission module="settings.company" action="edit">
      <SetupDone />
    </RequirePermission>
  );
}
