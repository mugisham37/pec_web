import type { Metadata } from "next";
import { SettingsHome } from "@/components/sections/admin/settings-home";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return <SettingsHome />;
}
