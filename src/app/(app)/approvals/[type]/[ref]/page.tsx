import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ApprovalsInbox } from "@/components/sections/operations/approvals-inbox";

export const metadata: Metadata = { title: "Approvals" };

async function Body({ params }: { params: Promise<{ type: string; ref: string }> }) {
  const { type, ref } = await params;
  return <ApprovalsInbox selType={type} selRef={decodeURIComponent(ref)} />;
}

/** S36 with one item open (list + detail; detail only on phones). */
export default function Page(props: PageProps<"/approvals/[type]/[ref]">) {
  return (
    <RequirePermission module="approvals">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
