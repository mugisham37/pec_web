"use client";

import type { SetupStepId } from "@/domain/settings";
import { InviteStep } from "./invite-step";
import { MoneyStep } from "./money-step";
import { ApprovalsStep, CompanyStep, DepartmentsStep, TaxesStep } from "./setup-steps";

const BODY: Record<SetupStepId, () => React.ReactNode> = {
  company: CompanyStep,
  departments: DepartmentsStep,
  money: MoneyStep,
  taxes: TaxesStep,
  approvals: ApprovalsStep,
  invite: InviteStep,
};

/** S59 step router (keyed so each step starts from the saved stores). */
export function SetupStep({ step }: { step: SetupStepId }) {
  const Body = BODY[step];
  return <Body key={step} />;
}
