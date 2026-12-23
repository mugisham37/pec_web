import type { Metadata } from "next";
import { Suspense } from "react";
import { AnnouncementBanner } from "@/components/blocks/announcement-banner";
import { AccountShell } from "@/components/account/screens";
import { Loading } from "@/components/blocks/loadable";
import { SiteHeader } from "@/components/site/chrome";
import { serifDisplay } from "@/lib/fonts";

export const metadata: Metadata = { title: "My account" };

/** Signed-in outsiders. The API scopes every record; a 401 sends the browser to /sign-in. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${serifDisplay.variable} min-h-dvh bg-subtle`}>
      <Suspense fallback={<div className="h-16 border-b border-line" />}>
        <SiteHeader />
      </Suspense>
      <AnnouncementBanner surface="account" />
      <main id="main">
        <Suspense fallback={<Loading />}>
          <AccountShell>
            <Suspense fallback={<Loading />}>{children}</Suspense>
          </AccountShell>
        </Suspense>
      </main>
    </div>
  );
}
