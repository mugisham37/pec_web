import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { PayeReturnPage } from "@/components/sections/compliance/paye-return";

export const metadata: Metadata = { title: "PAYE & RSSB return" };

async function Body({ params }: { params: Promise<{ period: string }> }) {
  const { period } = await params;
  return <PayeReturnPage period={period} />;
}

/** S61 PAYE & RSSB return for one month (?tab=employees|rates|payments|history, ?employee=). */
export default function Page(props: PageProps<"/taxes/paye/[period]">) {
  return (
    <RequirePermission module="taxes">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
