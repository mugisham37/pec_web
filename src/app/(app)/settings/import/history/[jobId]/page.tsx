import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportGate } from "@/components/sections/admin/import/import-gate";
import { ImportJobDetail } from "@/components/sections/admin/import/import-job";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";

export const metadata: Metadata = { title: "Import" };

async function Body({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return <ImportJobDetail jobId={decodeURIComponent(jobId)} />;
}

/** S60-b finished import: created records and undo (24 h). */
export default function Page(props: PageProps<"/settings/import/history/[jobId]">) {
  return (
    <Suspense>
      <AdminSettingsLayout>
        <ImportGate>
          <Body params={props.params} />
        </ImportGate>
      </AdminSettingsLayout>
    </Suspense>
  );
}

export const instant = false;
