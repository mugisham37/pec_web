import type { Metadata } from "next";
import { EventTasksTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "Tasks" };

export default function Page() {
  return <EventTasksTab />;
}

export const instant = false;
