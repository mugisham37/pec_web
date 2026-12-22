import type { ReactNode } from "react";
import { ProfileShell } from "@/components/sections/profile/profile-shell";

/** S58 My profile: identity card + page list beside every profile page. */
export default function Layout({ children }: { children: ReactNode }) {
  return <ProfileShell>{children}</ProfileShell>;
}
