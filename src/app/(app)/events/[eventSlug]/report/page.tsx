import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { EventReportPage } from "@/components/sections/events/report";

export const metadata: Metadata = { title: "Event report" };

async function Body({ params }: { params: Promise<{ eventSlug: string }> }) {
  const { eventSlug } = await params;
  return <EventReportPage slug={eventSlug} />;
}

/** S25 close event report: checklist blocks close; figures lock after close. */
export default function Page(props: PageProps<"/events/[eventSlug]/report">) {
  return (
    <RequirePermission module="events">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
