import type { Metadata } from "next";
import { Suspense } from "react";
import { Contractor } from "@/components/field/contractor";

export const metadata: Metadata = { title: "My jobs", manifest: "/field.webmanifest" };

/** Outside the field layout: contractors are not staff, they sign in with their account. */
export default function Page() {
  return (
    <main className="mx-auto min-h-dvh max-w-xl bg-canvas">
      <Suspense>
        <Contractor />
      </Suspense>
    </main>
  );
}
