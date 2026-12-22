import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { LandlordStatementDoc } from "@/components/sections/real-estate/landlords";

export const metadata: Metadata = { title: "Landlord statement" };

async function Body({ params }: { params: Promise<{ landlordSlug: string }> }) {
  const { landlordSlug } = await params;
  return <LandlordStatementDoc slug={decodeURIComponent(landlordSlug)} />;
}

/** S15 printable statement (?period=). */
export default function Page(props: PageProps<"/real-estate/landlords/[landlordSlug]/statement">) {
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
