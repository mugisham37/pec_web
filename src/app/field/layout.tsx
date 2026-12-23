import type { Metadata } from "next";
import { Suspense } from "react";
import { ServerGuard } from "@/components/auth/server-guard";
import { FieldRuntime } from "@/components/field/screens";

export const metadata: Metadata = { title: "Field", manifest: "/field.webmanifest" };

export default function FieldLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh max-w-xl bg-canvas">
      <ServerGuard />
      <FieldRuntime />
      <Suspense>{children}</Suspense>
    </main>
  );
}
