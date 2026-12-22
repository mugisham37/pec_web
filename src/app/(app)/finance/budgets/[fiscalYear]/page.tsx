import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { BudgetsPage } from "@/components/sections/finance/budgets";

export const metadata: Metadata = { title: "Budgets" };

async function Body({ params }: { params: Promise<{ fiscalYear: string }> }) {
  const { fiscalYear } = await params;
  return <BudgetsPage fiscalYear={decodeURIComponent(fiscalYear)} />;
}

/** S44 budgets for one fiscal year. */
export default function Page(props: PageProps<"/finance/budgets/[fiscalYear]">) {
  return (
    <RequirePermission module="budgets">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
