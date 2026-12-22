import type { Metadata } from "next";
import { EventAttendeesTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "Attendees" };

export default function Page() {
  return <EventAttendeesTab />;
}

export const instant = false;
