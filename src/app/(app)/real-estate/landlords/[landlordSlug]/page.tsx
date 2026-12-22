import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { LandlordDetail } from "@/components/sections/real-estate/landlords";

export const metadata: Metadata = { title: "Landlord" };

async function Body({ params }: { params: Promise<{ landlordSlug: string }> }) {
  const { landlordSlug } = await params;
  return <LandlordDetail slug={decodeURIComponent(landlordSlug)} />;
}

/** S15 landlord statement and payout (?period=&compare=1). */
export default function Page(props: PageProps<"/real-estate/landlords/[landlordSlug]">) {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
