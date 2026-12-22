import type { Metadata } from "next";
import { Suspense } from "react";
import { SetupResumeCard } from "@/components/sections/setup/setup-done";
import { CompanyDashboard } from "@/components/sections/company/company-dashboard";

export const metadata: Metadata = { title: "Company dashboard" };

/** S07: CEO and Finance (auditor read-only). Period, chart range and open approval live in the URL. */
export default function DashboardPage() {
  return (
    <Suspense>
      <div className="mb-5 empty:hidden">
        <SetupResumeCard />
      </div>
      <CompanyDashboard />
    </Suspense>
  );
}
