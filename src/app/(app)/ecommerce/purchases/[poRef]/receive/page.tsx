import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReceivePo } from "@/components/sections/ecommerce/purchases";

export const metadata: Metadata = { title: "Receive goods" };

async function Body({ params }: { params: Promise<{ poRef: string }> }) {
  const { poRef } = await params;
  return <ReceivePo poRef={decodeURIComponent(poRef)} />;
}

/** S31 receive mode. */
export default function Page(props: PageProps<"/ecommerce/purchases/[poRef]/receive">) {
  return (
    <RequirePermission module="ecommerce" action="edit">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
