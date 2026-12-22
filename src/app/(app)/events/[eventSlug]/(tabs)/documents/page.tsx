import type { Metadata } from "next";
import { EventDocumentsTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return <EventDocumentsTab />;
}

export const instant = false;
