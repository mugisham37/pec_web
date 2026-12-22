import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { DocumentsPage } from "@/components/sections/records/documents";

export const metadata: Metadata = { title: "Documents" };

/** S52 documents (?folder=&file=&q=&tag=&view=). */
export default function Page() {
  return (
    <RequirePermission module="documents">
      <Suspense>
        <DocumentsPage />
      </Suspense>
    </RequirePermission>
  );
}
