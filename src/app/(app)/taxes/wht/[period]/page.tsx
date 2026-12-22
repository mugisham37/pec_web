import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { WhtReturnPage } from "@/components/sections/compliance/wht-return";

export const metadata: Metadata = { title: "Withholding tax return" };

async function Body({ params }: { params: Promise<{ period: string }> }) {
  const { period } = await params;
  return <WhtReturnPage period={period} />;
}

/** S61-b withholding tax (15%) return for one month. */
export default function Page(props: PageProps<"/taxes/wht/[period]">) {
  return (
    <RequirePermission module="taxes">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
