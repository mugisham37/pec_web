import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ApprovalRulesHistory } from "@/components/sections/operations/approval-rules";

export const metadata: Metadata = { title: "Approval rules" };

async function Body({ params }: { params: Promise<{ flow: string }> }) {
  const { flow } = await params;
  return <ApprovalRulesHistory flow={flow} />;
}

/** S37 approval rules. */
export default function Page(props: PageProps<"/settings/approval-rules/[flow]/history">) {
  return (
    <RequirePermission module="settings">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
