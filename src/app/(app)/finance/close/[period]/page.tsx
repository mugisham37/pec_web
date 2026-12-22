import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ClosePage } from "@/components/sections/finance/close";

export const metadata: Metadata = { title: "Month-end close" };

async function Body({ params }: { params: Promise<{ period: string }> }) {
  const { period } = await params;
  return <ClosePage period={decodeURIComponent(period)} />;
}

/** S47 month-end close. */
export default function Page(props: PageProps<"/finance/close/[period]">) {
  return (
    <RequirePermission module="reconciliation">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
