import { Suspense } from "react";
import { AdminNav } from "@/components/admin/screens";
import { ServerGuard } from "@/components/auth/server-guard";
import { Loading } from "@/components/blocks/loadable";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <ServerGuard />
      <Suspense>
        <AdminNav />
      </Suspense>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
    </div>
  );
}
