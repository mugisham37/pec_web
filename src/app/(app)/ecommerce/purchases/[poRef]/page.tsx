import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { PoPage } from "@/components/sections/ecommerce/purchases";

export const metadata: Metadata = { title: "Purchase order" };

async function Body({ params }: { params: Promise<{ poRef: string }> }) {
  const { poRef } = await params;
  return <PoPage poRef={decodeURIComponent(poRef)} />;
}

/** S31 purchase order page. */
export default function Page(props: PageProps<"/ecommerce/purchases/[poRef]">) {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
