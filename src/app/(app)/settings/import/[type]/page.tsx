import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ImportFlow } from "@/components/sections/admin/import/import-flow";
import { ImportGate } from "@/components/sections/admin/import/import-gate";
import { isImportType } from "@/domain/import-rules";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";

export const metadata: Metadata = { title: "Import" };

async function Body({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!isImportType(type)) notFound();
  return (
    <ImportGate type={type}>
      <ImportFlow type={type} />
    </ImportGate>
  );
}

/** S60 `/settings/import/[type]?step=upload|match|check|run`. */
export default function Page(props: PageProps<"/settings/import/[type]">) {
  return (
    <Suspense>
      <AdminSettingsLayout>
        <Body params={props.params} />
      </AdminSettingsLayout>
    </Suspense>
  );
}

// Like the other param routes: no generateStaticParams (prerendering the 7 types read URL
// state and the session outside a request); the whole tree sits in one Suspense.
export const instant = false;
