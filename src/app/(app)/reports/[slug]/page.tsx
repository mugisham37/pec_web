import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ReportNotFound } from "@/components/sections/finance/reports";
import { reportBySlug } from "@/data/selectors/reports";

export const metadata: Metadata = { title: "Report" };

async function Body({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = reportBySlug(decodeURIComponent(slug));
  if (r) redirect(r.href);
  return <ReportNotFound slug={decodeURIComponent(slug)} />;
}

/** Old /reports/<slug> links: open the report's viewer or live list. */
export default function Page(props: PageProps<"/reports/[slug]">) {
  return (
    <Suspense>
      <Body params={props.params} />
    </Suspense>
  );
}

export const instant = false;
