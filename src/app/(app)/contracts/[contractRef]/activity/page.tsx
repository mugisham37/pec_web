import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ContractDetail } from "@/components/sections/compliance/contract-detail";

export const metadata: Metadata = { title: "Contract" };

async function Body({ params }: { params: Promise<{ contractRef: string }> }) {
  const { contractRef } = await params;
  return <ContractDetail contractRef={decodeURIComponent(contractRef)} tab="activity" />;
}

/** S51 contract detail · activity tab (?renew=as-is|new-price). */
export default function Page(props: PageProps<"/contracts/[contractRef]/activity">) {
  return (
    <RequirePermission module="contracts">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
