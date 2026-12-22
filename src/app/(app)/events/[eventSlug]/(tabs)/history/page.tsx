import type { Metadata } from "next";
import { EventHistoryTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "History" };

export default function Page() {
  return <EventHistoryTab />;
}

export const instant = false;
