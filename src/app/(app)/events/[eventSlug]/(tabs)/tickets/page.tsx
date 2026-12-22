import type { Metadata } from "next";
import { EventTicketsTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "Tickets" };

export default function Page() {
  return <EventTicketsTab />;
}

export const instant = false;
