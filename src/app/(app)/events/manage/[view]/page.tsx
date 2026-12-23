import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { EventOps } from "@/components/sections/events/ops";

async function View({ params }: { params: Promise<{ view: string }> }) {
  return <EventOps view={(await params).view} />;
}

export default function Page(props: { params: Promise<{ view: string }> }) {
  return (
    <RequirePermission module="events">
      <Suspense>
        <View params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
