import type { ReactNode } from "react";
import { ServerGuard } from "@/components/auth/server-guard";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <ServerGuard module="settings.company" />
      {children}
    </>
  );
}
