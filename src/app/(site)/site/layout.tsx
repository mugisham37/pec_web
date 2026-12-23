import type { Metadata } from "next";
import { Suspense } from "react";
import { AnnouncementBanner } from "@/components/blocks/announcement-banner";
import { Loading } from "@/components/blocks/loadable";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { serifDisplay } from "@/lib/fonts";

/** The public site. Its URLs have no /site prefix: src/proxy.ts adds it on the site host. */
export const metadata: Metadata = {
  title: { default: "PEC", template: "%s · PEC" },
  description: "Rentals, event tickets and shopping in Rwanda.",
  robots: { index: true, follow: true },
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${serifDisplay.variable} flex min-h-dvh flex-col bg-subtle`}>
      <Suspense fallback={<div className="h-16 border-b border-line" />}>
        <SiteHeader />
      </Suspense>
      <AnnouncementBanner surface="site" />
      <main id="main" className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl p-6">
              <Loading />
            </div>
          }
        >
          {children}
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
