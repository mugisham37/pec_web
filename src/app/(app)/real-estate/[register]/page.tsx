import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { RegisterPage } from "@/components/sections/real-estate/registers";
import { REGISTERS } from "@/components/sections/real-estate/register-config";

export const metadata: Metadata = { title: "Real estate" };

export function generateStaticParams() {
  return Object.keys(REGISTERS).map((register) => ({ register }));
}

/** The real-estate registers of plan §6.1 (listings, applications, notices, meters…). */
export default function Page() {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <RegisterPage />
      </Suspense>
    </RequirePermission>
  );
}
