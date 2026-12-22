import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyForm } from "@/components/sections/auth/verify-form";

export const metadata: Metadata = { title: "Two-step verification" };

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyForm />
    </Suspense>
  );
}
