import type { Metadata } from "next";
import { EventBudgetTab } from "@/components/sections/events/event-tabs";

export const metadata: Metadata = { title: "Budget & costs" };

export default function Page() {
  return <EventBudgetTab />;
}

export const instant = false;
