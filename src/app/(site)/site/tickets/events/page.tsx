import type { Metadata } from "next";
import { EventsSearch } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Events" };

export default function Page() {
  return <EventsSearch />;
}
