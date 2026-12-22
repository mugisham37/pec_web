import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { SetupStep } from "@/components/sections/setup/setup-step";
import { SETUP_STEPS, type SetupStepId } from "@/domain/settings";

export const metadata: Metadata = { title: "Set up PEC" };

export function generateStaticParams() {
  return SETUP_STEPS.map((step) => ({ step }));
}

async function Body({ params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  if (!SETUP_STEPS.includes(step as SetupStepId)) notFound();
  return <SetupStep step={step as SetupStepId} />;
}

/** S59 first-run setup wizard, one URL per step. */
export default function Page(props: { params: Promise<{ step: string }> }) {
  return (
    <RequirePermission module="settings.company" action="edit">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}
