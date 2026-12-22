import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReturnPage } from "@/components/sections/ecommerce/returns";

export const metadata: Metadata = { title: "Return" };

async function Body({ params }: { params: Promise<{ returnRef: string }> }) {
  const { returnRef } = await params;
  return <ReturnPage retRef={decodeURIComponent(returnRef)} />;
}

/** S32 return page. */
export default function Page(props: PageProps<"/ecommerce/returns/[returnRef]">) {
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
