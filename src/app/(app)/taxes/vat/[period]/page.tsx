import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { VatReturnPage } from "@/components/sections/compliance/vat-return";

export const metadata: Metadata = { title: "VAT return" };

async function Body({ params }: { params: Promise<{ period: string }> }) {
  const { period } = await params;
  return <VatReturnPage period={period} />;
}

/** S49 VAT return for one month (?line= drill panel, ?panel=history). */
export default function Page(props: PageProps<"/taxes/vat/[period]">) {
  return (
    <RequirePermission module="taxes">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
