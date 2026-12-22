import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { EventSetupRoute, type SetupStep } from "@/components/sections/events/setup";

export const metadata: Metadata = { title: "Event setup" };

async function Body({ params }: { params: Promise<{ eventSlug: string; step: string }> }) {
  const { eventSlug, step } = await params;
  return <EventSetupRoute slug={eventSlug} step={step as SetupStep} />;
}

/** S21 resumable wizard (also used to edit a published event). */
export default function Page(props: PageProps<"/events/[eventSlug]/setup/[step]">) {
  return (
    <RequirePermission module="events" action="edit">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
