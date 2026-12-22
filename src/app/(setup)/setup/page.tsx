import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { SetupEntry } from "@/components/sections/setup/setup-done";

export const metadata: Metadata = { title: "Set up PEC" };

export default function Page() {
  return (
    <RequirePermission module="settings.company" action="edit">
      <SetupEntry />
    </RequirePermission>
  );
}
