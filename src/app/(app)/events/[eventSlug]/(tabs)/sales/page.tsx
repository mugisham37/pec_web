import type { Metadata } from "next";
import { EventSalesTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "Sales" };

export default function Page() {
  return <EventSalesTab />;
}

export const instant = false;
