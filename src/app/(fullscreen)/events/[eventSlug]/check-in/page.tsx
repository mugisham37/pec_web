import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { CheckInScreen } from "@/components/sections/events/check-in";

export const metadata: Metadata = { title: "Check-in" };

async function Body({ params }: { params: Promise<{ eventSlug: string }> }) {
  const { eventSlug } = await params;
  return <CheckInScreen slug={eventSlug} />;
}

/** S24 door scanner: ?gate=, fullscreen, offline-capable. */
export default function Page(props: PageProps<"/events/[eventSlug]/check-in">) {
  return (
    <RequirePermission module="events" action="check-in">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
