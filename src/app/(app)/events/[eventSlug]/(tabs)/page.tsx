import type { Metadata } from "next";
import { EventOverviewTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "Event" };

export default function Page() {
  return <EventOverviewTab />;
}

export const instant = false;
