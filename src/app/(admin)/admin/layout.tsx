import type { Metadata } from "next";
import { Suspense } from "react";

/** Platform owner console, on the admin host (src/proxy.ts adds the /admin prefix). */
export const metadata: Metadata = { title: { default: "Platform", template: "%s · PEC Platform" } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Suspense>{children}</Suspense>;
}
